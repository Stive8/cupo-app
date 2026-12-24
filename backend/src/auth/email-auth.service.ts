import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { APP_NAME } from '../common/constants';
import { lockContact } from '../common/lock-contact';
import { isTestMode } from '../common/test-mode';
import { EmailService } from '../notifications/email.service';
import { User, UserRole } from '../users/entities/user.entity';
import { AuthService } from './auth.service';
import { VerifyEmailDto } from './dto/email.dto';
import { EmailCode } from './entities/email-code.entity';
import {
  CODE_MINUTES,
  OneTimeCodesService,
  WRONG_CODE,
} from './one-time-codes.service';

/** Entrada de quien reserva mientras los códigos llegan al correo. */
@Injectable()
export class EmailAuthService {
  private readonly logger = new Logger(EmailAuthService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly emailService: EmailService,
    private readonly codes: OneTimeCodesService,
  ) {}

  /**
   * El código solo vuelve en la respuesta en modo de pruebas y sin correo
   * configurado. Si el envío falla no se muestra: cualquiera vería reservas ajenas.
   */
  async sendCode(email: string): Promise<{ testCode: string | null }> {
    const canSend = this.emailService.canSend();
    if (!canSend && !isTestMode(this.config)) {
      throw new ServiceUnavailableException(
        'Por ahora no podemos enviar códigos. Abre tu reserva con el enlace que te enviamos',
      );
    }

    const code = await this.dataSource.transaction(async (manager) => {
      await lockContact(manager, email);
      return this.codes.create(manager, EmailCode, email);
    });
    if (!canSend) return { testCode: code };

    try {
      await this.emailService.send({
        to: email,
        subject: `Tu código de ${APP_NAME}`,
        text: [
          `Tu código de ${APP_NAME} es ${code}. Vence en ${CODE_MINUTES} minutos.`,
          'No lo compartas con nadie: sirve para confirmar una reserva o ver las tuyas. Si no lo pediste, ignora este correo.',
        ].join('\n\n'),
      });
    } catch (error) {
      this.logger.error(`No salió el código: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'No pudimos enviar el correo. Revisa que esté bien escrito e intenta de nuevo en un minuto',
      );
    }
    return { testCode: null };
  }

  /** Entra con el código. La primera vez crea la cuenta. */
  async verify({ email, code }: VerifyEmailDto) {
    const user = await this.dataSource.transaction(async (manager) => {
      await lockContact(manager, email);
      if (!(await this.codes.use(manager, EmailCode, email, code))) return null;
      return this.findOrCreate(manager, email);
    });
    if (!user) {
      throw new UnauthorizedException(WRONG_CODE);
    }
    return this.authService.buildAuthResponse(user);
  }

  /**
   * Va aparte de `users.email`, que es de quien entra con contraseña: el dueño de
   * un negocio también puede reservar con su mismo correo.
   */
  private async findOrCreate(
    manager: EntityManager,
    bookingEmail: string,
  ): Promise<User> {
    const existing = await manager.findOne(User, { where: { bookingEmail } });
    if (existing) return existing;
    const [last] = await manager.find(Booking, {
      where: { customerEmail: bookingEmail, byBusiness: false },
      order: { createdAt: 'DESC' },
      take: 1,
    });
    return manager.save(
      manager.create(User, {
        email: null,
        passwordHash: null,
        fullName: last?.customerName ?? 'Cliente',
        phone: null,
        bookingEmail,
        role: UserRole.CUSTOMER,
      }),
    );
  }
}
