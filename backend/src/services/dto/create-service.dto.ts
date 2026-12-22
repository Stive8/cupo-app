import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';
import { Trim } from '../../common/transforms';

export class CreateServiceDto {
  @IsUUID()
  businessId: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @IsInt()
  @IsPositive()
  @Max(1440)
  durationMinutes: number;

  // Entre COP $1.000 y $20.000.000: el máximo cabe en la columna INT.
  @IsInt()
  @Min(100_000, { message: 'El precio mínimo es $1.000' })
  @Max(2_000_000_000, { message: 'El precio máximo es $20.000.000' })
  priceCents: number;

  @OptionalNotNull()
  @IsIn(['COP'])
  currency?: string;
}
