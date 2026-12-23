import { ConfigService } from '@nestjs/config';

/** Por dónde llegan los códigos de quien reserva. */
export type CodeChannel = 'email' | 'whatsapp';

/**
 * Por ahora al correo. Con `CODE_CHANNEL=whatsapp` vuelven al celular, que es más
 * fácil para quien reserva, sin cambiar nada más. Lo comprobado con un código es lo
 * que abre "Mis reservas": el correo o el celular.
 */
export const codeChannel = (config: ConfigService): CodeChannel =>
  config.get<string>('CODE_CHANNEL')?.trim() === 'whatsapp'
    ? 'whatsapp'
    : 'email';
