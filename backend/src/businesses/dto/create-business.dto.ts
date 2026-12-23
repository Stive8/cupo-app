import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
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
import { IsMobile } from '../../common/decorators/is-mobile.decorator';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';
import { Trim } from '../../common/transforms';
import { CITIES } from '../../cities/cities';
import { ServiceDataDto } from '../../services/dto/create-service.dto';
import type { DayHours } from '../entities/business.entity';
import { IsOpeningHours } from './opening-hours.validator';

const CITY_CODES = CITIES.map((city) => city.code);

export class CreateBusinessDto {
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

  @OptionalNotNull()
  @IsInt()
  @Min(1)
  @Max(100)
  depositPercentage?: number;

  @IsOpeningHours()
  openingHours: DayHours[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1439)
  nightStartsAt?: number | null;

  /** Un negocio nace con sus canchas, listo para recibir reservas. */
  @IsArray()
  @ArrayNotEmpty({ message: 'Agrega al menos una cancha' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ServiceDataDto)
  services: ServiceDataDto[];
}
