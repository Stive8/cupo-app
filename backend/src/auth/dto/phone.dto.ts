import { Matches } from 'class-validator';
import { IsMobile } from '../../common/decorators/is-mobile.decorator';

export class PhoneDto {
  @IsMobile()
  phone: string;
}

export class VerifyPhoneDto extends PhoneDto {
  @Matches(/^\d{6}$/, { message: 'El código tiene 6 dígitos' })
  code: string;
}
