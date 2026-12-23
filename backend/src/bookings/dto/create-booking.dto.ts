import {
  IsBoolean,
  IsDateString,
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
import { HAS_OFFSET, OFFSET_MESSAGE } from '../../agenda/dto/agenda.dto';
import { MAX_TURNS } from '../../common/constants';
import { IsDay } from '../../common/decorators/is-day.decorator';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';
import { NormalizePhone, Trim } from '../../common/transforms';

/** Hora a la que empieza la reserva y en qué cancha. */
export class RescheduleBookingDto {
  @IsUUID()
  serviceId: string;

  @IsDateString()
  @Matches(HAS_OFFSET, { message: OFFSET_MESSAGE })
  startTime: string;
}

export class CreateBookingDto extends RescheduleBookingDto {
  /** Turnos seguidos; uno si no se envía. */
  @OptionalNotNull()
  @IsInt()
  @Min(1)
  @Max(MAX_TURNS, { message: `Puedes reservar máximo ${MAX_TURNS} turnos` })
  turns?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

/** Reserva que el negocio aparta para alguien que llamó o llegó. */
export class CreateManualBookingDto extends CreateBookingDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe a nombre de quién queda' })
  @MaxLength(120)
  customerName: string;

  @IsOptional()
  @NormalizePhone()
  @Matches(/^\+573\d{9}$/, {
    message: 'El celular debe tener 10 dígitos y empezar por 3',
  })
  customerPhone?: string;
}

export class NoShowDto {
  @IsBoolean()
  noShow: boolean;
}

export class ListBookingsQueryDto {
  /** Solo las que tocan ese día. */
  @IsOptional()
  @IsDay()
  day?: string;

  /** Solo las que faltan por jugar. */
  @IsOptional()
  @Matches(/^true$/)
  upcoming?: string;
}
