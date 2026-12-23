import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../../users/users.service';
import { UserRole } from '../../users/entities/user.entity';

export interface JwtPayload {
  sub: string;
  role: UserRole;
}

/** Al cambiar la contraseña, las sesiones de antes dejan de servir. `iat` va en segundos. */
const isFromOldPassword = (iat: number, changedAt: Date | null): boolean =>
  changedAt !== null && iat < Math.floor(changedAt.getTime() / 1000);

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET')!,
    });
  }

  async validate(payload: JwtPayload & { iat: number }): Promise<JwtPayload> {
    const user = await this.usersService.findById(payload.sub);
    if (!user || isFromOldPassword(payload.iat, user.passwordChangedAt)) {
      throw new UnauthorizedException('La sesión ya no es válida');
    }
    return { sub: user.id, role: user.role };
  }
}
