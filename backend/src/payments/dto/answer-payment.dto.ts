import { IsBoolean } from 'class-validator';

export class AnswerPaymentDto {
  /** Si al negocio le llegó el anticipo. */
  @IsBoolean()
  received: boolean;
}
