import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { APP_NAME } from '../common/constants';
import { lockContact } from '../common/lock-contact';
import { isTestMode } from '../common/test-mode';
import { EmailService } from '../notifications/email.service';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { ResetPasswordDto } from './dto/password.dto';
import { PasswordCode } from './entities/password-code.entity';
import {
  CODE_MINUTES,
  OneTimeCodesService,
  WRONG_CODE,
} from './one-time-codes.service';

/** Contraseña olvidada: un código al correo de la cuenta y una contraseña nueva. */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly codes: OneTimeCodesService,
  ) {}

  /**
   * En modo de pruebas, y sin correo configurado, el código vuelve en la
   * respuesta: quien sepa el correo de un negocio puede entrar a su cuenta.
   * Con el correo configurado responde igual si no hay cuenta.
   */
  async sendCode(email: string): Promise<{ testCode: string | null }> {
    const canSend = this.emailService.canSend();
    if (!canSend && !isTestMode(this.config)) {
      throw new ServiceUnavailableException(
        'Por ahora no podemos enviar correos. Escríbenos desde la página de contacto y te ayudamos a entrar',
      );
    }

    const { code, user } = await this.dataSource.transaction(
      async (manager) => {
        await lockContact(manager, email);
        return {
          code: await this.codes.create(manager, PasswordCode, email),
          user: await this.findAccount(email, manager),
        };
      },
    );
    if (!canSend) {
      if (!user) {
        throw new NotFoundException(
          'Ningún negocio usa ese correo. Revísalo y prueba otra vez',
        );
      }
      return { testCode: code };
    }
    if (!user) return { testCode: null };

    try {
      await this.emailService.send({
        to: email,
        subject: `Tu código para cambiar la contraseña de ${APP_NAME}`,
        text: [
          `Hola, ${user.fullName}.`,
          `Tu código para cambiar la contraseña de ${APP_NAME} es ${code}. Vence en ${CODE_MINUTES} minutos.`,
          'No lo compartas con nadie. Si no lo pediste, ignora este correo: tu contraseña sigue igual.',
        ].join('\n\n'),
      });
    } catch (error) {
      this.logger.error(
        `No salió el código para cambiar la contraseña: ${(error as Error).message}`,
      );
      throw new ServiceUnavailableException(
        'No pudimos enviar el correo. Intenta de nuevo en un minuto',
      );
    }
    return { testCode: null };
  }

  /** Cambia la contraseña, cierra las sesiones abiertas y entra. */
  async reset({ email, code, password }: ResetPasswordDto) {
    const passwordHash = await this.authService.hashPassword(password);
    const user = await this.dataSource.transaction(async (manager) => {
      await lockContact(manager, email);
      if (!(await this.codes.use(manager, PasswordCode, email, code))) {
        return null;
      }
      const account = await this.findAccount(email, manager);
      if (!account) return null;
      account.passwordHash = passwordHash;
      account.passwordChangedAt = new Date();
      return manager.save(account);
    });
    if (!user) throw new UnauthorizedException(WRONG_CODE);
    return this.authService.buildAuthResponse(user);
  }

  /** Quien entra con su celular no tiene contraseña que cambiar. */
  private async findAccount(
    email: string,
    manager: EntityManager,
  ): Promise<User | null> {
    const user = await this.usersService.findByEmail(email, manager);
    return user?.passwordHash ? user : null;
  }
}
