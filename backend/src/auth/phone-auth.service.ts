import {
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { DataSource, EntityManager, IsNull, MoreThan, Not } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { lockPhone } from '../common/lock-phone';
import { isTestMode } from '../common/test-mode';
import { MINUTE_MS } from '../common/time';
import { NotificationsService } from '../notifications/notifications.service';
import { User, UserRole } from '../users/entities/user.entity';
import { AuthService } from './auth.service';
import { VerifyPhoneDto } from './dto/phone.dto';
import { PhoneCode } from './entities/phone-code.entity';

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_MS = 30_000;
const MAX_CODES_PER_HOUR = 5;

/** Entrada de quien reserva: celular y un código, sin contraseña. */
@Injectable()
export class PhoneAuthService {
  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /** En modo de pruebas, y sin WhatsApp configurado, el código vuelve en la respuesta. */
  async sendCode(phone: string): Promise<{ testCode: string | null }> {
    const canSend = this.notificationsService.canSendWhatsApp();
    if (!canSend && !isTestMode(this.config)) {
      throw new ServiceUnavailableException(
        'Por ahora no podemos enviar códigos. Abre tu reserva con el enlace que te enviamos',
      );
    }

    const code = String(randomInt(1_000_000)).padStart(6, '0');
    await this.dataSource.transaction(async (manager) => {
      await lockPhone(manager, phone);
      await this.assertMaySend(manager, phone);
      await manager.save(
        manager.create(PhoneCode, {
          phone,
          codeHash: this.hash(phone, code),
          expiresAt: new Date(Date.now() + CODE_MINUTES * MINUTE_MS),
        }),
      );
    });
    if (!canSend) return { testCode: code };

    await this.notificationsService.sendWhatsApp(
      phone,
      `Tu código de Cupo es ${code}. Vence en ${CODE_MINUTES} minutos. No lo compartas con nadie.`,
    );
    return { testCode: null };
  }

  /** Entra con el código. La primera vez crea la cuenta. */
  async verify({ phone, code }: VerifyPhoneDto) {
    // El intento fallido debe quedar guardado: el error sale después de la transacción.
    const user = await this.dataSource.transaction(async (manager) => {
      await lockPhone(manager, phone);
      // Solo sirve el último código enviado.
      const [last] = await manager.find(PhoneCode, {
        where: { phone },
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
        return null;
      }
      const isRight = timingSafeEqual(
        Buffer.from(last.codeHash),
        Buffer.from(this.hash(phone, code)),
      );
      if (!isRight) {
        last.attempts += 1;
        await manager.save(last);
        return null;
      }
      await manager.softRemove(last);
      return this.findOrCreate(manager, phone);
    });
    if (!user) {
      throw new UnauthorizedException(
        'El código no es correcto o ya venció. Revísalo o pide otro',
      );
    }
    return this.authService.buildAuthResponse(user);
  }

  private async assertMaySend(
    manager: EntityManager,
    phone: string,
  ): Promise<void> {
    const recent = await manager.find(PhoneCode, {
      where: {
        phone,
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

  /**
   * Una cuenta con correo puede tener escrito un celular ajeno: solo cuenta el
   * celular que se comprobó con un código.
   */
  private async findOrCreate(
    manager: EntityManager,
    phone: string,
  ): Promise<User> {
    const existing = await manager.findOne(User, {
      where: { phone, phoneVerifiedAt: Not(IsNull()) },
    });
    if (existing) return existing;
    const [last] = await manager.find(Booking, {
      where: { customerPhone: phone, byBusiness: false },
      order: { createdAt: 'DESC' },
      take: 1,
    });
    return manager.save(
      manager.create(User, {
        email: null,
        passwordHash: null,
        fullName: last?.customerName ?? 'Cliente',
        phone,
        phoneVerifiedAt: new Date(),
        role: UserRole.CUSTOMER,
      }),
    );
  }

  private hash(phone: string, code: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`phone-code:${phone}:${code}`)
      .digest('hex');
  }
}
