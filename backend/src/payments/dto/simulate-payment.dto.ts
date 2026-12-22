import { IsIn } from 'class-validator';

export class SimulatePaymentDto {
  @IsIn(['approved', 'rejected'])
  outcome: 'approved' | 'rejected';
}
