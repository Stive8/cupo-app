import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NormalizeEmail, NormalizePhone, Trim } from '../../common/transforms';
import { UserRole } from '../../users/entities/user.entity';

export class RegisterDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;

  // bcrypt solo usa los primeros 72 bytes.
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72, { message: 'La contraseña puede tener máximo 72 caracteres' })
  password: string;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu nombre' })
  @MaxLength(120)
  fullName: string;

  @IsOptional()
  @NormalizePhone()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Escribe un teléfono válido, por ejemplo 3001234567',
  })
  phone?: string;

  /** Quien reserva no se registra: usa su celular. */
  @IsIn([UserRole.BUSINESS_OWNER])
  role: UserRole;
}
