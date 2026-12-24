import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Not } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { lockContact } from '../common/lock-contact';
import { isTestMode } from '../common/test-mode';
import { NotificationsService } from '../notifications/notifications.service';
import { User, UserRole } from '../users/entities/user.entity';
import { AuthService } from './auth.service';
import { VerifyPhoneDto } from './dto/phone.dto';
import { PhoneCode } from './entities/phone-code.entity';
import {
  CODE_MINUTES,
  OneTimeCodesService,
  WRONG_CODE,
} from './one-time-codes.service';

/** Entrada de quien reserva: celular y un código, sin contraseña. */
@Injectable()
export class PhoneAuthService {
  private readonly logger = new Logger(PhoneAuthService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
    private readonly codes: OneTimeCodesService,
  ) {}

  /** En modo de pruebas, y sin WhatsApp configurado, el código vuelve en la respuesta. */
  async sendCode(phone: string): Promise<{ testCode: string | null }> {
    const canSend = this.notificationsService.canSendWhatsApp(phone);
    if (!canSend && !isTestMode(this.config)) {
      throw new ServiceUnavailableException(
        'Por ahora no podemos enviar códigos. Abre tu reserva con el enlace que te enviamos',
      );
    }

    const code = await this.dataSource.transaction(async (manager) => {
      await lockContact(manager, phone);
      return this.codes.create(manager, PhoneCode, phone);
    });
    if (!canSend) return { testCode: code };

    try {
      await this.notificationsService.sendWhatsApp(
        phone,
        `Tu código de Reservanza es ${code}. Vence en ${CODE_MINUTES} minutos. No lo compartas con nadie.`,
      );
    } catch (error) {
      // En las pruebas nadie se queda sin poder reservar porque Twilio lo rechace.
      if (!isTestMode(this.config)) throw error;
      this.logger.error(`No salió el código: ${(error as Error).message}`);
      return { testCode: code };
    }
    return { testCode: null };
  }

  /** Entra con el código. La primera vez crea la cuenta. */
  async verify({ phone, code }: VerifyPhoneDto) {
    const user = await this.dataSource.transaction(async (manager) => {
      await lockContact(manager, phone);
      if (!(await this.codes.use(manager, PhoneCode, phone, code))) return null;
      return this.findOrCreate(manager, phone);
    });
    if (!user) {
      throw new UnauthorizedException(WRONG_CODE);
    }
    return this.authService.buildAuthResponse(user);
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
}
