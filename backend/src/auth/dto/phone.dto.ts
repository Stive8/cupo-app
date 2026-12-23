import { Matches } from 'class-validator';
import { IsMobile } from '../../common/decorators/is-mobile.decorator';

/** Código de 6 dígitos que llega al celular. */
export const IsCode = () =>
  Matches(/^\d{6}$/, { message: 'El código tiene 6 dígitos' });

export class PhoneDto {
  @IsMobile()
  phone: string;
}

export class VerifyPhoneDto extends PhoneDto {
  @IsCode()
  code: string;
}
