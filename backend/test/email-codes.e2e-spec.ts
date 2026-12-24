process.env.CODE_CHANNEL = 'email';

import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { EmailCode } from '../src/auth/entities/email-code.entity';
import { Booking } from '../src/bookings/entities/booking.entity';
import { Email, EmailService } from '../src/notifications/email.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { createTestApp } from './utils/test-app';
import {
  createActiveBusiness,
  newCustomer,
  registerOwner,
  simulatePayment,
  turnIn,
  uniqueEmail,
} from './utils/fixtures';

describe('Códigos y avisos al correo (e2e)', () => {
  let app: INestApplication;
  let send: jest.SpyInstance<Promise<void>, [Email]>;
  let owner: { token: string; email: string };
  let freeCourt: string;
  let paidCourt: string;
  let hour = 48;

  const http = (method: 'get' | 'post', path: string, token?: string) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const courtOf = async (businessId: string): Promise<string> =>
    (await http('get', `/services/business/${businessId}`).expect(200)).body
      .data[0].id;

  beforeAll(async () => {
    app = await createTestApp();
    owner = await registerOwner(app);
    freeCourt = await courtOf(
      await createActiveBusiness(app, owner.token, { depositPercentage: 0 }),
    );
    paidCourt = await courtOf(
      await createActiveBusiness(app, owner.token, { depositPercentage: 50 }),
    );
  });
  beforeEach(() => {
    const email = app.get(EmailService);
    jest.spyOn(email, 'canSend').mockReturnValue(true);
    send = jest.spyOn(email, 'send').mockResolvedValue();
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  const newEmailCustomer = () => ({
    ...newCustomer({ customerName: 'Ana Ruiz' }),
    customerEmail: uniqueEmail('ana'),
  });
  type EmailCustomer = ReturnType<typeof newEmailCustomer>;

  /** Pasa medio minuto, lo que hay que esperar entre dos códigos. */
  const waitForNext = (recipient: string) =>
    app
      .get(DataSource)
      .getRepository(EmailCode)
      .update({ recipient }, { createdAt: new Date(Date.now() - 60_000) });
  const askCode = async (email: string): Promise<string> => {
    await waitForNext(email.trim().toLowerCase());
    const res = await http('post', '/auth/email/code').send({ email });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ testCode: null });
    const { to, text } = send.mock.calls.at(-1)![0];
    expect(to).toBe(email.trim().toLowerCase());
    return /\d{6}/.exec(text)![0];
  };
  const login = async (email: string): Promise<string> => {
    const code = await askCode(email);
    const res = await http('post', '/auth/email/verify')
      .send({ email, code })
      .expect(200);
    return res.body.data.accessToken;
  };
  const reserve = (
    serviceId: string,
    customer: Partial<EmailCustomer>,
    code?: string,
  ) =>
    http('post', '/bookings').send({
      ...customer,
      serviceIds: [serviceId],
      startTime: turnIn((hour += 2)),
      code,
    });
  const mine = async (token: string): Promise<string[]> =>
    (await http('get', '/bookings/me', token).expect(200)).body.data.map(
      ({ id }: { id: string }) => id,
    );
  const sentTo = (email: string) =>
    send.mock.calls.map(([each]) => each).filter(({ to }) => to === email);
  /** Manda lo pendiente, aunque haya más de un lote de otras pruebas. */
  const dispatch = async () => {
    for (let i = 0; i < 5; i++) {
      await app.get(NotificationsService).dispatchPending();
    }
  };

  it('dice por dónde van los códigos', async () => {
    const res = await http('get', '/notifications/channels').expect(200);
    expect(res.body.data).toEqual({
      whatsapp: false,
      email: true,
      codes: 'email',
    });
  });

  it('sin anticipo, confirma con el código del correo', async () => {
    const customer = newEmailCustomer();
    await reserve(freeCourt, customer).expect(400);
    const { customerEmail, ...withoutEmail } = customer;
    await reserve(freeCourt, withoutEmail, '123456').expect(400);

    const code = await askCode(customerEmail);
    const wrong = code === '000000' ? '111111' : '000000';
    await reserve(freeCourt, customer, wrong).expect(401);
    // El de otra persona no sirve.
    await reserve(freeCourt, newEmailCustomer(), code).expect(401);
    const res = await reserve(freeCourt, customer, code).expect(201);
    expect(res.body.data.status).toBe('confirmed');
    await reserve(freeCourt, customer, code).expect(401);
  });

  it('un celular ajeno no abre reservas: solo el correo comprobado', async () => {
    const customer = newEmailCustomer();
    const code = await askCode(customer.customerEmail);
    const { id } = (await reserve(freeCourt, customer, code).expect(201)).body
      .data;

    const phone = customer.customerPhone;
    await http('post', '/auth/phone/code').send({ phone }).expect(503);
    await http('post', '/auth/phone/verify')
      .send({ phone, code: '123456' })
      .expect(503);

    expect(await mine(await login(uniqueEmail('intruso')))).toEqual([]);
    const upper = ` ${customer.customerEmail.toUpperCase()} `;
    expect(await mine(await login(upper))).toEqual([id]);
    expect(await mine(await login(customer.customerEmail))).toEqual([id]);
  });

  it('el dueño de un negocio reserva con su mismo correo, sin tocar su cuenta', async () => {
    const customer = { ...newEmailCustomer(), customerEmail: owner.email };
    const code = await askCode(owner.email);
    const { id } = (await reserve(freeCourt, customer, code).expect(201)).body
      .data;
    const token = await login(owner.email);
    expect(await mine(token)).toEqual([id]);
    await http('get', '/businesses/me', token).expect(403);
    await http('get', '/businesses/me', owner.token).expect(200);
  });

  it('cuenta el límite por correo y por celular', async () => {
    const customer = newEmailCustomer();
    const { customerEmail } = customer;
    for (let i = 0; i < 3; i++) {
      const phone = newCustomer().customerPhone;
      const code = await askCode(customerEmail);
      await reserve(
        freeCourt,
        { ...customer, customerPhone: phone },
        code,
      ).expect(201);
    }
    const code = await askCode(customerEmail);
    await reserve(freeCourt, customer, code).expect(409);
  });

  it('si el correo no sale, no muestra el código', async () => {
    send.mockRejectedValue(new Error('Brevo 403'));
    const res = await http('post', '/auth/email/code').send({
      email: uniqueEmail('ana'),
    });
    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toMatch(/\d{6}"/);
  });

  it('sin correo configurado lo muestra solo en modo de pruebas', async () => {
    jest.spyOn(app.get(EmailService), 'canSend').mockReturnValue(false);
    const ask = () =>
      http('post', '/auth/email/code').send({ email: uniqueEmail('ana') });
    expect((await ask().expect(200)).body.data.testCode).toMatch(/^\d{6}$/);
    const config = app.get(ConfigService);
    const get = config.get.bind(config);
    jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) =>
        key === 'NODE_ENV' ? 'production' : get(key),
      );
    await ask().expect(503);
  });

  it('avisa por correo la confirmación, el cambio y la cancelación', async () => {
    const customer = newEmailCustomer();
    const booking = (await reserve(paidCourt, customer).expect(201)).body.data;
    await simulatePayment(app, booking);
    await dispatch();
    const [confirmed, ...others] = sentTo(customer.customerEmail);
    expect(others).toEqual([]);
    expect(confirmed.subject).toBe('Tu reserva fue confirmada');
    expect(confirmed.text).toContain(`/r/${booking.link}`);

    await http('post', `/bookings/link/${booking.link}/reschedule`)
      .send({ serviceId: paidCourt, startTime: turnIn((hour += 2)) })
      .expect(201);
    await dispatch();
    expect(sentTo(customer.customerEmail).at(-1)!.subject).toBe(
      'Tu reserva cambió de hora',
    );

    await http(
      'post',
      `/bookings/${booking.id}/cancel-by-business`,
      owner.token,
    ).expect(201);
    await dispatch();
    expect(sentTo(customer.customerEmail).at(-1)!.subject).toBe(
      'Tu reserva fue cancelada',
    );
  });

  it('al corregir el correo cambia el enlace y le llega la confirmación', async () => {
    const customer = newEmailCustomer();
    const booking = (await reserve(paidCourt, customer).expect(201)).body.data;
    await simulatePayment(app, booking);
    const customerEmail = uniqueEmail('bien');
    const correct = (link: string) =>
      http('post', `/bookings/link/${link}/email`).send({ customerEmail });
    const { link } = (await correct(booking.link).expect(201)).body.data;
    expect(link).not.toBe(booking.link);
    await http('get', `/bookings/link/${booking.link}`).expect(404);
    const view = await http('get', `/bookings/link/${link}`).expect(200);
    expect(view.body.data.customer.email).toBe(customerEmail);
    expect(view.body.data.link).toBe(link);
    await dispatch();
    expect(sentTo(customerEmail).at(-1)!.text).toContain(`/r/${link}`);

    // Sin anticipo ya se comprobó con el código.
    const free = newEmailCustomer();
    const code = await askCode(free.customerEmail);
    const firm = (await reserve(freeCourt, free, code).expect(201)).body.data;
    await correct(firm.link).expect(409);
  });

  it('los enlaces de las reservas sin correo siguen sirviendo', async () => {
    const booking = (await reserve(paidCourt, newCustomer()).expect(201)).body
      .data;
    const saved = await app
      .get(DataSource)
      .getRepository(Booking)
      .findOneByOrFail({ id: booking.id });
    expect(saved.customerEmail).toBeNull();
    const view = await http('get', `/bookings/link/${booking.link}`);
    expect(view.status).toBe(200);
    expect(view.body.data.canCorrectEmail).toBe(false);
  });
});
