import {
  IsDateString,
  IsInt,
  IsPositive,
  IsUUID,
  Matches,
  Max,
} from 'class-validator';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';

/** Sin zona horaria, la hora dependería de dónde corra el servidor. */
const HAS_OFFSET = /(Z|[+-]\d{2}:\d{2})$/;

export class CreateSlotDto {
  @IsUUID()
  businessId: string;

  @IsUUID()
  serviceId: string;

  @IsDateString()
  @Matches(HAS_OFFSET, { message: 'La hora debe incluir zona horaria' })
  startTime: string;

  @IsDateString()
  @Matches(HAS_OFFSET, { message: 'La hora debe incluir zona horaria' })
  endTime: string;

  @OptionalNotNull()
  @IsInt()
  @IsPositive()
  @Max(100)
  capacity?: number;
}
