import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { EntityManager } from 'typeorm';
import { User, UserRole } from '../users/entities/user.entity';
import { EMAIL_TAKEN, UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const PASSWORD_SALT_ROUNDS = 10;
/** Quien maneja un negocio. Los demás duran lo que diga JWT_EXPIRES_IN. */
const PANEL_ROLES = [UserRole.BUSINESS_OWNER, UserRole.BUSINESS_STAFF];
const PANEL_SESSION = '30d';
const WRONG_LOGIN =
  'El correo o la contraseña no son correctos. Revísalos y prueba otra vez';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto, manager?: EntityManager) {
    const existing = await this.usersService.findByEmail(dto.email, manager);
    if (existing) {
      throw new ConflictException(EMAIL_TAKEN);
    }

    const passwordHash = await this.hashPassword(dto.password);
    const user = await this.usersService.create(
      {
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone ?? null,
        role: dto.role,
      },
      manager,
    );

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto, manager?: EntityManager) {
    const user = await this.usersService.findByEmail(dto.email, manager);
    // Quien entra con su celular no tiene contraseña.
    if (!user?.passwordHash) {
      throw new UnauthorizedException(WRONG_LOGIN);
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException(WRONG_LOGIN);
    }

    return this.buildAuthResponse(user);
  }

  /**
   * Cuenta de un encargado invitado. Si ya es encargado de otro negocio, entra
   * con su contraseña de siempre.
   */
  async registerOrLoginStaff(
    dto: LoginDto & { fullName: string },
    manager: EntityManager,
  ) {
    const existing = await this.usersService.findByEmail(dto.email, manager);
    if (!existing) {
      return this.register({ ...dto, role: UserRole.BUSINESS_STAFF }, manager);
    }
    if (existing.role !== UserRole.BUSINESS_STAFF) {
      throw new ConflictException(
        'Ese correo ya tiene otra cuenta en Reservanza. Usa uno distinto',
      );
    }
    return this.login(dto, manager);
  }

  hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
  }

  buildAuthResponse({ id, role, email, fullName }: User) {
    // El panel se abre a diario en el mismo celular: volver a entrar cada día estorba.
    const accessToken = this.jwtService.sign(
      { sub: id, role },
      PANEL_ROLES.includes(role) ? { expiresIn: PANEL_SESSION } : {},
    );
    return {
      accessToken,
      user: { id, email, fullName, role },
    };
  }
}
