import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NormalizeEmail, Trim } from '../../common/transforms';

export class InviteMemberDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre del encargado' })
  @MaxLength(120)
  name: string;
}

export class AcceptInvitationDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;

  // bcrypt solo usa los primeros 72 bytes.
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72, { message: 'La contraseña puede tener máximo 72 caracteres' })
  password: string;
}
