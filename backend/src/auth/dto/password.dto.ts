import { IsEmail, Matches } from 'class-validator';
import { NormalizeEmail } from '../../common/transforms';
import { IsNewPassword } from '../../common/decorators/is-new-password.decorator';

export class ForgotPasswordDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email: string;
}

export class ResetPasswordDto extends ForgotPasswordDto {
  @Matches(/^\d{6}$/, { message: 'El código tiene 6 dígitos' })
  code: string;

  @IsNewPassword()
  password: string;
}
