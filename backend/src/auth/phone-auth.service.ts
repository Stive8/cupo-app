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
import { codeChannel } from '../common/code-channel';
import { lockContact } from '../common/lock-contact';
import { isTestMode } from '../common/test-mode';
import { WhatsAppService } from '../notifications/whatsapp.service';
import { User, UserRole } from '../users/entities/user.entity';
import { AuthService } from './auth.service';
import { VerifyPhoneDto } from './dto/phone.dto';
import { PhoneCode } from './entities/phone-code.entity';
import { OneTimeCodesService, WRONG_CODE } from './one-time-codes.service';

/** Entrada de quien reserva: celular y un código, sin contraseña. */
@Injectable()
export class PhoneAuthService {
  private readonly logger = new Logger(PhoneAuthService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly whatsApp: WhatsAppService,
    private readonly codes: OneTimeCodesService,
  ) {}

  /** En modo de pruebas, y si no puede salir por WhatsApp, el código vuelve en la respuesta. */
  async sendCode(phone: string): Promise<{ testCode: string | null }> {
    this.assertInUse();
    const canSend = this.whatsApp.canSendCodeTo(phone);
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
      await this.whatsApp.sendCode(phone, code);
    } catch (error) {
      // En las pruebas nadie se queda sin poder reservar porque Meta lo rechace.
      if (!isTestMode(this.config)) throw error;
      this.logger.error(`No salió el código: ${(error as Error).message}`);
      return { testCode: code };
    }
    return { testCode: null };
  }

  /** Entra con el código. La primera vez crea la cuenta. */
  async verify({ phone, code }: VerifyPhoneDto) {
    this.assertInUse();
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
   * Mientras los códigos van al correo, nadie comprueba celulares: el código saldría
   * en pantalla y con un celular ajeno se verían sus reservas.
   */
  private assertInUse(): void {
    if (codeChannel(this.config) !== 'whatsapp') {
      throw new ServiceUnavailableException(
        'Ahora el código llega al correo. Vuelve a cargar la página',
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
}
