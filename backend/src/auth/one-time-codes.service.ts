import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { EntityManager, MoreThan } from 'typeorm';
import { MINUTE_MS } from '../common/time';
import { EmailCode } from './entities/email-code.entity';
import { PasswordCode } from './entities/password-code.entity';
import { PhoneCode } from './entities/phone-code.entity';

export const CODE_MINUTES = 10;
export const WRONG_CODE =
  'El código no es correcto o ya venció. Revísalo o pide otro';
const MAX_ATTEMPTS = 5;
const RESEND_MS = 30_000;
const MAX_CODES_PER_HOUR = 5;

type CodeKind = typeof PhoneCode | typeof EmailCode | typeof PasswordCode;

/** Un código para una cosa no sirve para otra. */
const purposeOf = (kind: CodeKind): string => {
  if (kind === PhoneCode) return 'phone-code';
  return kind === EmailCode ? 'email-code' : 'password-code';
};

/**
 * Códigos de 6 dígitos. Se llama dentro de una transacción que ya puso en fila
 * lo que pasa con ese celular o correo.
 */
@Injectable()
export class OneTimeCodesService {
  constructor(private readonly config: ConfigService) {}

  async create(
    manager: EntityManager,
    kind: CodeKind,
    recipient: string,
  ): Promise<string> {
    await this.assertMaySend(manager, kind, recipient);
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    await manager.save(
      manager.create(kind, {
        recipient,
        codeHash: this.hash(kind, recipient, code),
        expiresAt: new Date(Date.now() + CODE_MINUTES * MINUTE_MS),
      }),
    );
    return code;
  }

  /**
   * Gasta el código si es correcto. Devuelve false en vez de lanzar un error para
   * que el intento fallido quede guardado: el error sale después de la transacción.
   */
  async use(
    manager: EntityManager,
    kind: CodeKind,
    recipient: string,
    code: string,
  ): Promise<boolean> {
    // Solo sirve el último código enviado.
    const [last] = await manager.find(kind, {
      where: { recipient },
      order: { createdAt: 'DESC' },
      withDeleted: true,
      take: 1,
    });
    if (
      !last ||
      last.deletedAt ||
      last.expiresAt <= new Date() ||
      last.attempts >= MAX_ATTEMPTS
    ) {
      return false;
    }
    const isRight = timingSafeEqual(
      Buffer.from(last.codeHash),
      Buffer.from(this.hash(kind, recipient, code)),
    );
    if (!isRight) {
      last.attempts += 1;
      await manager.save(last);
      return false;
    }
    await manager.softRemove(last);
    return true;
  }

  private async assertMaySend(
    manager: EntityManager,
    kind: CodeKind,
    recipient: string,
  ): Promise<void> {
    const recent = await manager.find(kind, {
      where: {
        recipient,
        createdAt: MoreThan(new Date(Date.now() - 60 * MINUTE_MS)),
      },
      order: { createdAt: 'DESC' },
      withDeleted: true,
    });
    const tooSoon =
      recent.length > 0 && Date.now() - +recent[0].createdAt < RESEND_MS;
    if (tooSoon || recent.length >= MAX_CODES_PER_HOUR) {
      throw new HttpException(
        tooSoon
          ? 'Ya te enviamos un código. Espera un momento antes de pedir otro'
          : 'Pediste muchos códigos. Vuelve a intentar en una hora',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private hash(kind: CodeKind, recipient: string, code: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`${purposeOf(kind)}:${recipient}:${code}`)
      .digest('hex');
  }
}
