import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { KIND_PATTERN } from '../../businesses/verticals';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';
import { Trim } from '../../common/transforms';

// Entre COP $1.000 y $7.000.000: tres turnos seguidos caben en la columna INT.
const MIN_PRICE = 100_000;
const MAX_PRICE = 700_000_000;
const MIN_MESSAGE = 'El precio mínimo es $1.000';
const MAX_MESSAGE = 'El precio máximo es $7.000.000';

export class ServiceDataDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Ponle un nombre' })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @Matches(KIND_PATTERN, { message: 'Ese tipo de cancha o servicio no sirve' })
  kind?: string | null;

  @IsInt()
  @Min(15)
  @Max(720)
  durationMinutes: number;

  @IsInt()
  @Min(MIN_PRICE, { message: MIN_MESSAGE })
  @Max(MAX_PRICE, { message: MAX_MESSAGE })
  priceCents: number;

  @IsOptional()
  @IsInt()
  @Min(MIN_PRICE, { message: MIN_MESSAGE })
  @Max(MAX_PRICE, { message: MAX_MESSAGE })
  nightPriceCents?: number | null;

  @IsOptional()
  @IsInt()
  @Min(MIN_PRICE, { message: MIN_MESSAGE })
  @Max(MAX_PRICE, { message: MAX_MESSAGE })
  weekendPriceCents?: number | null;

  @IsOptional()
  @IsInt()
  @Min(MIN_PRICE, { message: MIN_MESSAGE })
  @Max(MAX_PRICE, { message: MAX_MESSAGE })
  weekendNightPriceCents?: number | null;

  @OptionalNotNull()
  @IsIn(['COP'])
  currency?: string;
}

export class CreateServiceDto extends ServiceDataDto {
  @IsUUID()
  businessId: string;
}
