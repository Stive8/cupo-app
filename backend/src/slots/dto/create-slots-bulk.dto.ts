import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Horarios repetidos. Fechas y horas están en hora de Colombia. */
export class CreateSlotsBulkDto {
  @IsUUID()
  businessId: string;

  @IsUUID()
  serviceId: string;

  @Matches(DATE, { message: 'La fecha inicial no es válida' })
  fromDate: string;

  @Matches(DATE, { message: 'La fecha final no es válida' })
  toDate: string;

  /** 0 = domingo … 6 = sábado. */
  @IsArray()
  @ArrayNotEmpty({ message: 'Elige al menos un día de la semana' })
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekdays: number[];

  @Matches(TIME, { message: 'La hora de apertura no es válida' })
  openTime: string;

  /** Si es menor o igual a la apertura, se entiende como el día siguiente. */
  @Matches(TIME, { message: 'La hora de cierre no es válida' })
  closeTime: string;
}
