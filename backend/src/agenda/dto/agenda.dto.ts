import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { IsDay } from '../../common/decorators/is-day.decorator';

/** Sin zona horaria, la hora dependería de dónde corra el servidor. */
export const HAS_OFFSET = /(Z|[+-]\d{2}:\d{2})$/;
export const OFFSET_MESSAGE = 'La hora debe incluir zona horaria';

export class DayQueryDto {
  @IsDay()
  day: string;
}

export class AvailabilityQueryDto {
  @IsDay()
  from: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  days?: number;

  /** Solo las horas de un servicio. */
  @IsOptional()
  @IsUUID()
  serviceId?: string;
}

/**
 * Rato que se cierra o se vuelve a abrir, en una cancha o para una persona. Sin
 * `serviceId` ni `staffMemberId`, para todos.
 */
export class ClosureDto {
  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @IsOptional()
  @IsUUID()
  staffMemberId?: string;

  @IsDateString({ strict: true }, { message: 'La hora no es válida' })
  @Matches(HAS_OFFSET, { message: OFFSET_MESSAGE })
  startTime: string;

  @IsDateString({ strict: true }, { message: 'La hora no es válida' })
  @Matches(HAS_OFFSET, { message: OFFSET_MESSAGE })
  endTime: string;
}
