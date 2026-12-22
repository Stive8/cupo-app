import { IsEmail, IsString } from 'class-validator';
import { NormalizeEmail } from '../../common/transforms';

export class LoginDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;

  @IsString()
  password: string;
}
