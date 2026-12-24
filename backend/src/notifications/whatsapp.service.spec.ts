import { ConfigService } from '@nestjs/config';
import {
  CODE_TEMPLATE,
  renderTemplate,
  TEMPLATES,
  templateDefinitions,
} from './whatsapp-templates';
import { WhatsAppService } from './whatsapp.service';

const ANA = '+573001234567';
const KEYS = {
  WHATSAPP_TOKEN: 'clave',
  WHATSAPP_PHONE_NUMBER_ID: '111',
  WHATSAPP_BUSINESS_ACCOUNT_ID: '222',
};

const build = (env: Record<string, string> = KEYS) =>
  new WhatsAppService(new ConfigService(env));

describe('WhatsApp templates', () => {
  it.each(Object.entries(TEMPLATES))(
    '%s follows the rules of Meta',
    (_, { body, example }) => {
      const used = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) =>
        Number(m[1]),
      );
      expect(used).toEqual(example.map((_: string, i: number) => i + 1));
      expect(body).not.toMatch(/^\{\{|\}\}[.\s]*$/);
      // Dos datos pegados también los rechaza.
      expect(body).not.toMatch(/\}\}\s*\{\{/);
    },
  );

  it('fills the same text for the email', () => {
    expect(
      renderTemplate({
        template: 'cupo_reserva_cancelada',
        params: ['Corte', 'Barbería $&', 'lunes', 'la canceló el negocio.'],
      }),
    ).toBe(
      'Tu reserva de Corte en Barbería $& para el lunes fue cancelada. Motivo: la canceló el negocio. Si tienes dudas, escríbele al negocio.',
    );
  });
});

describe('WhatsAppService', () => {
  let fetchMock: jest.SpyInstance;
  const sentTo = (call: number) => {
    const [url, init] = fetchMock.mock.calls[call] as [string, RequestInit];
    return { url, body: JSON.parse((init.body as string) ?? 'null') as object };
  };
  const answerTemplates = (...templates: { name: string; status: string }[]) =>
    fetchMock.mockImplementation((_, init?: RequestInit) =>
      Promise.resolve(
        Response.json(
          init?.method === 'GET'
            ? { data: templates.map((t) => ({ ...t, language: 'es' })) }
            : { id: '1' },
        ),
      ),
    );

  beforeEach(() => {
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementation(() => Promise.resolve(Response.json({})));
  });
  afterEach(() => fetchMock.mockRestore());

  it('promises nothing without the keys', async () => {
    const service = build({});
    expect(service.canWriteTo()).toBe(false);
    await expect(service.sendCode(ANA, '123456')).rejects.toThrow(
      'no está configurado',
    );
    await service.refreshTemplates();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('writes to everyone when there is no list', () => {
    expect(build().canWriteTo()).toBe(true);
    expect(build().canWriteTo(ANA)).toBe(true);
  });

  it('writes only to the test phones, and promises nothing to the rest', async () => {
    const service = build({
      ...KEYS,
      WHATSAPP_TEST_PHONES: `${ANA}, +573007654321`,
    });
    expect(service.canWriteTo()).toBe(false);
    expect(service.canWriteTo('+573007654321')).toBe(true);
    expect(service.canWriteTo('+573000000000')).toBe(false);
    await expect(service.reply('+573000000000', 'Hola')).rejects.toThrow(
      'prueba',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a template with its data on one line', async () => {
    await build().sendTemplate(
      ANA,
      {
        template: 'cupo_reserva_confirmada',
        params: ['Fútbol\n5', 'El Gol', 'lunes', ''],
      },
      'aviso-1',
    );
    const { url, body } = sentTo(0);
    expect(url).toBe('https://graph.facebook.com/v26.0/111/messages');
    expect(body).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: ANA,
      type: 'template',
      template: {
        name: 'cupo_reserva_confirmada',
        language: { code: 'es' },
        components: [
          {
            type: 'body',
            parameters: ['Fútbol 5', 'El Gol', 'lunes', '-'].map((text) => ({
              type: 'text',
              text,
            })),
          },
        ],
      },
      biz_opaque_callback_data: 'aviso-1',
    });
  });

  it('says why Meta refused', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { error: { code: 131030, message: 'Recipient not in allowed list' } },
        { status: 400 },
      ),
    );
    await expect(build().reply(ANA, 'Hola')).rejects.toThrow(
      'Meta 400 (131030): Recipient not in allowed list',
    );
  });

  it('creates only the missing templates when it starts', async () => {
    const [first, ...missing] = templateDefinitions();
    answerTemplates({ name: first.name, status: 'APPROVED' });
    build().onApplicationBootstrap();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const calls = fetchMock.mock.calls.map((_, i) => sentTo(i));
    const created = calls
      .filter(({ url, body }) => body && url.endsWith('/message_templates'))
      .map(({ body }) => (body as { name: string }).name);
    expect(created).toEqual(missing.map(({ name }) => name));
    expect(
      calls.filter(({ url }) => url.endsWith('/222/subscribed_apps')),
    ).toHaveLength(1);
  });

  it('sends codes only once Meta approved their template', async () => {
    const service = build();
    expect(service.canSendCodeTo(ANA)).toBe(false);
    answerTemplates({ name: CODE_TEMPLATE, status: 'PENDING' });
    await service.refreshTemplates();
    expect(service.canSendCodeTo(ANA)).toBe(false);
    answerTemplates({ name: CODE_TEMPLATE, status: 'APPROVED' });
    await service.refreshTemplates();
    expect(service.canSendCodeTo(ANA)).toBe(true);
    // Mirar el estado cada hora no crea plantillas.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
