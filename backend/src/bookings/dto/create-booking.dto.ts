import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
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
import { IsCode } from '../../auth/dto/phone.dto';
import { HAS_OFFSET, OFFSET_MESSAGE } from '../../agenda/dto/agenda.dto';
import { MAX_TURNS } from '../../common/constants';
import { IsDay } from '../../common/decorators/is-day.decorator';
import { IsBookingEmail } from '../../common/decorators/is-booking-email.decorator';
import { IsMobile } from '../../common/decorators/is-mobile.decorator';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';
import { Trim } from '../../common/transforms';
import { BookingSource } from '../entities/booking.entity';

class StartDto {
  @IsDateString({ strict: true }, { message: 'La hora no es válida' })
  @Matches(HAS_OFFSET, { message: OFFSET_MESSAGE })
  startTime: string;
}

/** Hora a la que empieza la reserva y en qué cancha, o con quién. */
export class RescheduleBookingDto extends StartDto {
  @IsUUID()
  serviceId: string;

  /** Con quién; sin enviar, con la misma persona. */
  @OptionalNotNull()
  @IsUUID()
  staffMemberId?: string;
}

class NewBookingDto extends StartDto {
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

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre' })
  @MaxLength(120)
  customerName: string;
}

/** Reserva desde la app, sin cuenta. */
export class CreateBookingDto extends NewBookingDto {
  /** Canchas que le sirven, iguales entre sí: se asigna la primera libre. En barberías, el servicio. */
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  serviceIds: string[];

  /** Con quién; sin enviar, con cualquiera que esté libre. */
  @OptionalNotNull()
  @IsUUID()
  staffMemberId?: string;

  /** El que se envió al correo, o al celular si van por WhatsApp. Hace falta si el negocio no pide anticipo. */
  @OptionalNotNull()
  @IsCode()
  code?: string;

  @IsMobile()
  customerPhone: string;

  /** Hace falta para el código si llega al correo; con anticipo, solo para los avisos. */
  @OptionalNotNull()
  @IsBookingEmail()
  customerEmail?: string;

  /** Lo que la pantalla dijo que vale; si ya cambió, no se reserva sin avisar. */
  @OptionalNotNull()
  @IsInt()
  @Min(0)
  totalCents?: number;

  /** Si encontró el negocio en la portada; sin enviar, llegó directo a su página. */
  @OptionalNotNull()
  @IsIn([BookingSource.MARKETPLACE, BookingSource.LINK])
  source?: BookingSource;
}

/** Reserva que el negocio aparta para alguien que llamó o llegó. */
export class CreateManualBookingDto extends NewBookingDto {
  @IsUUID()
  serviceId: string;

  /** Con quién; obligatorio si la agenda es de cada persona. */
  @OptionalNotNull()
  @IsUUID()
  staffMemberId?: string;

  @IsOptional()
  @IsMobile()
  customerPhone?: string;
}

export class CancelBookingDto {
  /** Lo que la pantalla prometió devolver; si ya cambió, no se cancela sin avisar. */
  @IsInt()
  @Min(0)
  refundCents: number;

  /** El anticipo que la pantalla dijo que perdía. */
  @IsInt()
  @Min(0)
  keptCents: number;
}

export class CorrectPhoneDto {
  @IsMobile()
  customerPhone: string;
}

export class CorrectEmailDto {
  @IsBookingEmail()
  customerEmail: string;
}

export class RepeatBookingDto {
  /** Semanas que se apartan de una vez. */
  @IsIn([4, 8, 12], { message: 'Elige 4, 8 o 12 semanas' })
  weeks: number;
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
