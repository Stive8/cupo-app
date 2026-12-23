import { IsBookingEmail } from '../../common/decorators/is-booking-email.decorator';
import { IsCode } from './phone.dto';

export class EmailDto {
  @IsBookingEmail()
  email: string;
}

export class VerifyEmailDto extends EmailDto {
  @IsCode()
  code: string;
}
