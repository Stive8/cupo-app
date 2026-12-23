import { ConfigService } from '@nestjs/config';
import { NotificationsService } from './notifications.service';

const build = (testPhones?: string) => {
  const values: Record<string, string | undefined> = {
    TWILIO_ACCOUNT_SID: `AC${'0'.repeat(32)}`,
    TWILIO_AUTH_TOKEN: 'prueba',
    WHATSAPP_TEST_PHONES: testPhones,
  };
  const config = { get: (key: string) => values[key] };
  const unused = {} as never;
  return new NotificationsService(
    config as ConfigService,
    unused,
    unused,
    unused,
    unused,
  );
};

describe('WhatsApp during the free trial', () => {
  it('writes to everyone when there is no list', () => {
    const service = build();
    expect(service.canSendWhatsApp()).toBe(true);
    expect(service.canSendWhatsApp('+573001234567')).toBe(true);
  });

  it('writes only to the phones in the trial, and promises nothing to the rest', async () => {
    const service = build('+573001234567, +573007654321');
    expect(service.canSendWhatsApp()).toBe(false);
    expect(service.canSendWhatsApp('+573007654321')).toBe(true);
    expect(service.canSendWhatsApp('+573000000000')).toBe(false);
    await expect(service.sendWhatsApp('+573000000000', 'Hola')).rejects.toThrow(
      'prueba',
    );
  });
});
