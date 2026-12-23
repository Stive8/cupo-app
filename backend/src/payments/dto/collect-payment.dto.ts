import { IsIn } from 'class-validator';
import { PaymentProvider } from '../entities/payment.entity';

/** Cómo pagó el cliente en el sitio. */
export class CollectPaymentDto {
  @IsIn([PaymentProvider.CASH, PaymentProvider.TRANSFER])
  provider: PaymentProvider.CASH | PaymentProvider.TRANSFER;
}
