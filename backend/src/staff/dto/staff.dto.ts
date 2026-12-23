import { OmitType, PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator';
import { Trim } from '../../common/transforms';

export class StaffDataDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre de quien atiende' })
  @MaxLength(60)
  name: string;

  /** 0 = domingo … 6 = sábado. */
  @OptionalNotNull()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(6, { message: 'Debe trabajar al menos un día' })
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  daysOff?: number[];
}

/** Al crear el negocio sus servicios aún no tienen id: van por su posición en la lista. */
export class NewStaffDto extends StaffDataDto {
  /** Sin enviar o null: hace todos. */
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty({ message: 'Elige al menos un servicio para cada persona' })
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  @Min(0, { each: true })
  serviceIndexes?: number[] | null;
}

export class CreateStaffDto extends StaffDataDto {
  @IsUUID()
  businessId: string;

  /** Sin enviar o null: hace todos, también los que se agreguen después. */
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty({ message: 'Elige al menos un servicio' })
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  serviceIds?: string[] | null;
}

export class UpdateStaffDto extends PartialType(
  OmitType(CreateStaffDto, ['businessId'] as const),
  { skipNullProperties: false },
) {}
