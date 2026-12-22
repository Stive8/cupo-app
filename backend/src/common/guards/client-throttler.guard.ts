import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * El frontend llama al backend desde su servidor, así que todas las visitas
 * llegan con la misma IP. El frontend manda la IP real firmada con JWT_SECRET;
 * sin firma válida se usa la IP de la conexión.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, any>): Promise<string> {
    const headers = req.headers as Record<string, string | undefined>;
    const clientIp = headers['x-client-ip'];
    const signature = headers['x-client-signature'];
    const secret = process.env.JWT_SECRET;

    if (clientIp && signature && secret) {
      const expected = createHmac('sha256', secret)
        .update(`client-ip:${clientIp}`)
        .digest('hex');
      const a = Buffer.from(expected);
      const b = Buffer.from(signature);
      if (a.length === b.length && timingSafeEqual(a, b)) {
        return Promise.resolve(clientIp);
      }
    }
    return Promise.resolve(req.ip as string);
  }
}
