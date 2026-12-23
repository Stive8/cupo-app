import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NormalizeEmail, Trim } from '../../common/transforms';
import { IsNewPassword } from '../../common/decorators/is-new-password.decorator';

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

  @IsNewPassword()
  password: string;
}
