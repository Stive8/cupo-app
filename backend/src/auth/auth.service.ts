import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { User, UserRole } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const PASSWORD_SALT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('El email ya está registrado');
    }

    const passwordHash = await bcrypt.hash(dto.password, PASSWORD_SALT_ROUNDS);
    const user = await this.usersService.create({
      email: dto.email,
      passwordHash,
      fullName: dto.fullName,
      phone: dto.phone ?? null,
      role: dto.role,
    });

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);
    // Quien entra con su celular no tiene contraseña.
    if (!user?.passwordHash) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    return this.buildAuthResponse(user);
  }

  /**
   * Cuenta de un encargado invitado. Si ya es encargado de otro negocio, entra
   * con su contraseña de siempre.
   */
  async registerOrLoginStaff(dto: LoginDto & { fullName: string }) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (!existing) {
      return this.register({ ...dto, role: UserRole.BUSINESS_STAFF });
    }
    if (existing.role !== UserRole.BUSINESS_STAFF) {
      throw new ConflictException(
        'Ese correo ya tiene otra cuenta en Cupo. Usa uno distinto',
      );
    }
    return this.login(dto);
  }

  buildAuthResponse({ id, role, email, fullName }: User) {
    const accessToken = this.jwtService.sign({ sub: id, role });
    return {
      accessToken,
      user: { id, email, fullName, role },
    };
  }
}
