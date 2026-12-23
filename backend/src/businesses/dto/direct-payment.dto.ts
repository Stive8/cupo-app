import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { IsMobile } from '../../common/decorators/is-mobile.decorator';
import { Trim } from '../../common/transforms';
import { DirectPayment } from '../entities/business.entity';

export class DirectPaymentDto implements DirectPayment {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe a nombre de quién está la cuenta' })
  @MaxLength(80)
  holder: string;

  @ValidateIf(({ nequi, breb }: DirectPaymentDto) => nequi !== null || !breb)
  @IsMobile()
  nequi: string | null;

  /** Un celular, un documento, un correo, un código o una que empieza por @. */
  @ValidateIf(({ breb }: DirectPaymentDto) => breb !== null)
  @Trim()
  @Matches(/^\S{4,92}$/, {
    message: 'Escribe la llave completa y sin espacios',
  })
  breb: string | null;
}
