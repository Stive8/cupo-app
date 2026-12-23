import { ConfigService } from '@nestjs/config';

/** Modo de pruebas: pagos sin Wompi y códigos en pantalla. Nunca en producción. */
export const isTestMode = (config: ConfigService): boolean =>
  config.get<string>('PAYMENTS_SIMULATED') === 'true' &&
  config.get<string>('NODE_ENV') !== 'production';
