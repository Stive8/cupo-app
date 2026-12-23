import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { PasswordCode } from '../src/auth/entities/password-code.entity';
import { Email, EmailService } from '../src/notifications/email.service';
import { createTestApp } from './utils/test-app';
import { registerOwner, TEST_PASSWORD, uniqueEmail } from './utils/fixtures';

const NEW_PASSWORD = 'otra-clave-456';

describe('Contraseña olvidada (e2e)', () => {
  let app: INestApplication;
  let codes: ReturnType<DataSource['getRepository']>;
  let send: jest.SpyInstance<Promise<void>, [Email]>;

  beforeAll(async () => {
    app = await createTestApp();
    codes = app.get(DataSource).getRepository(PasswordCode);
  });
  beforeEach(() => {
    const email = app.get(EmailService);
    jest.spyOn(email, 'canSend').mockReturnValue(true);
    send = jest.spyOn(email, 'send').mockResolvedValue();
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(path).send(body);

  const askCode = async (email: string): Promise<string> => {
    await post('/auth/password/code', { email }).expect(200);
    return /\d{6}/.exec(send.mock.calls.at(-1)![0].text)![0];
  };
  const reset = (email: string, code: string, password = NEW_PASSWORD) =>
    post('/auth/password/reset', { email, code, password });
  const age = (email: string, field: 'createdAt' | 'expiresAt', ms: number) =>
    codes.update({ recipient: email }, { [field]: new Date(Date.now() - ms) });
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

  it('cambia la contraseña, entra y cierra las sesiones de antes', async () => {
    const owner = await registerOwner(app);
    const me = (token: string) =>
      request(app.getHttpServer())
        .get('/businesses/me')
        .set('Authorization', `Bearer ${token}`);
    await me(owner.token).expect(200);
    // El token guarda la hora en segundos.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const code = await askCode(` ${owner.email.toUpperCase()} `);
    expect(send.mock.calls[0][0].to).toBe(owner.email);
    const res = await reset(owner.email, code).expect(200);

    await me(res.body.data.accessToken).expect(200);
    await me(owner.token).expect(401);
    const login = { email: owner.email, password: TEST_PASSWORD };
    await post('/auth/login', login).expect(401);
    await post('/auth/login', { ...login, password: NEW_PASSWORD }).expect(200);
    // Cada código sirve una vez.
    await reset(owner.email, code, 'tercera-clave').expect(401);
  });

  it('responde igual si el correo no tiene cuenta, sin enviar nada', async () => {
    const owner = await registerOwner(app);
    const known = await post('/auth/password/code', { email: owner.email });
    const unknown = await post('/auth/password/code', {
      email: uniqueEmail('nadie'),
    });
    expect(unknown.status).toBe(known.status);
    // Con correo, el código nunca vuelve en la respuesta.
    expect(known.body.data).toEqual({ testCode: null });
    expect(unknown.body.data).toEqual(known.body.data);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('deja de aceptar el código después de 5 intentos', async () => {
    const { email } = await registerOwner(app);
    const code = await askCode(email);
    for (let i = 0; i < 5; i++) await reset(email, wrong(code)).expect(401);
    await reset(email, code).expect(401);
  });

  it('no acepta un código vencido ni el de otra cuenta', async () => {
    const { email } = await registerOwner(app);
    const other = await registerOwner(app);
    const code = await askCode(email);
    await reset(other.email, code).expect(401);
    await age(email, 'expiresAt', 1000);
    await reset(email, code).expect(401);
  });
});

describe('Contraseña olvidada: límites (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  const ask = (email: string) =>
    request(app.getHttpServer()).post('/auth/password/code').send({ email });

  it('sin correo configurado, muestra el código solo en modo de pruebas', async () => {
    const { email } = await registerOwner(app);
    const res = await ask(email).expect(200);
    const { testCode } = res.body.data;
    expect(testCode).toMatch(/^\d{6}$/);
    await request(app.getHttpServer())
      .post('/auth/password/reset')
      .send({ email, code: testCode, password: NEW_PASSWORD })
      .expect(200);
    await ask(uniqueEmail('nadie')).expect(404);

    const config = app.get(ConfigService);
    const get = config.get.bind(config);
    jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) =>
        key === 'NODE_ENV' ? 'production' : get(key),
      );
    const other = await registerOwner(app);
    const blocked = await ask(other.email).expect(503);
    expect(blocked.body.data?.testCode).toBeUndefined();
  });

  it('avisa si el correo no sale, y espera entre códigos', async () => {
    const { email } = await registerOwner(app);
    const service = app.get(EmailService);
    jest.spyOn(service, 'canSend').mockReturnValue(true);
    jest.spyOn(service, 'send').mockRejectedValue(new Error('Brevo 403'));
    await ask(email).expect(503);
    await ask(email).expect(429);
  });

  it('no acepta una contraseña corta', async () => {
    await request(app.getHttpServer())
      .post('/auth/password/reset')
      .send({ email: 'a@b.co', code: '123456', password: 'corta' })
      .expect(400);
  });
});
