import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';

const BREVO = { BREVO_API_KEY: 'clave', BREVO_FROM_EMAIL: 'cupo@ejemplo.com' };
const EMAIL = {
  to: 'ana@ejemplo.com',
  subject: 'Hola',
  text: 'Hola, <Ana>.\n\nTu código es 123456.',
};

const service = (env: Record<string, string>) =>
  new EmailService(new ConfigService(env));

describe('EmailService', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  it('no puede enviar sin la clave y el remitente', () => {
    expect(service({}).canSend()).toBe(false);
    expect(service({ BREVO_API_KEY: 'clave' }).canSend()).toBe(false);
    expect(service(BREVO).canSend()).toBe(true);
  });

  it('envía por la API de Brevo, sin dejar pasar HTML', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 201 }));

    await service(BREVO).send(EMAIL);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers).toMatchObject({ 'api-key': 'clave' });
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { name: 'Reservanza', email: 'cupo@ejemplo.com' },
      to: [{ email: 'ana@ejemplo.com' }],
      subject: 'Hola',
      htmlContent: '<p>Hola, &lt;Ana&gt;.</p><p>Tu código es 123456.</p>',
      textContent: EMAIL.text,
    });
  });

  it('avisa si Brevo rechaza el correo', async () => {
    fetchMock.mockResolvedValue(new Response('sin activar', { status: 403 }));

    await expect(service(BREVO).send(EMAIL)).rejects.toThrow(
      'Brevo 403: sin activar',
    );
  });

  it('usa Resend si también está configurado', async () => {
    fetchMock.mockResolvedValue(Response.json({ id: '1' }));

    await service({
      ...BREVO,
      RESEND_API_KEY: 're_1',
      RESEND_FROM_EMAIL: 'cupo@tucupo.com',
    }).send(EMAIL);

    expect(String(fetchMock.mock.calls[0][0])).toContain('api.resend.com');
  });
});
