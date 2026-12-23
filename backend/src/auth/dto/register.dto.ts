import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { NormalizeEmail, NormalizePhone, Trim } from '../../common/transforms';
import { IsNewPassword } from '../../common/decorators/is-new-password.decorator';
import { UserRole } from '../../users/entities/user.entity';

export class RegisterDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;

  @IsNewPassword()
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
