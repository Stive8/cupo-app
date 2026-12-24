import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { NewStaffDto } from '../../staff/dto/staff.dto';
import { IsMobile } from '../../common/decorators/is-mobile.decorator';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';
import { Trim } from '../../common/transforms';
import { CITIES } from '../../cities/cities';
import { ServiceDataDto } from '../../services/dto/create-service.dto';
import { BusinessVertical } from '../entities/business.entity';
import type { DayHours } from '../entities/business.entity';
import { OPEN_VERTICALS } from '../verticals';
import { DirectPaymentDto } from './direct-payment.dto';
import { IsDayHours, IsOpeningHours } from './opening-hours.validator';

const CITY_CODES = CITIES.map((city) => city.code);

export class CreateBusinessDto {
  /** Tipo de negocio; canchas si no se envía. No se puede cambiar después. */
  @OptionalNotNull()
  @IsIn(OPEN_VERTICALS, { message: 'Elige el tipo de negocio' })
  vertical?: BusinessVertical;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre del negocio' })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe la dirección' })
  @MaxLength(200)
  address: string;

  /** Celular al que escribe quien reservó, si necesita hablar con el negocio. */
  @IsOptional()
  @IsMobile()
  phone?: string | null;

  /** Código DANE; el nombre de la ciudad sale de la lista. */
  @IsIn(CITY_CODES, { message: 'Elige tu ciudad de la lista' })
  cityCode: string;

  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  /** Cero: no pide anticipo, y quien reserva comprueba su celular. */
  @OptionalNotNull()
  @IsInt()
  @Min(0)
  @Max(100)
  depositPercentage?: number;

  /** A dónde le pagan el anticipo por fuera de Reservanza; null para no recibirlo así. */
  @IsOptional()
  @ValidateNested()
  @Type(() => DirectPaymentDto)
  directPayment?: DirectPaymentDto | null;

  @IsOpeningHours()
  openingHours: DayHours[];

  /** Si los festivos tienen su propio horario, en `holidayHours`. */
  @OptionalNotNull()
  @IsBoolean()
  hasHolidayHours?: boolean;

  @IsDayHours()
  holidayHours?: DayHours;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1439)
  nightStartsAt?: number | null;

  /** Un negocio nace con sus canchas o servicios, listo para recibir reservas. */
  @IsArray()
  @ArrayNotEmpty({ message: 'Agrega al menos una cancha o servicio' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ServiceDataDto)
  services: ServiceDataDto[];

  /** Quienes atienden, si la agenda va por persona. */
  @OptionalNotNull()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => NewStaffDto)
  staff?: NewStaffDto[];
}
