import { IsEnum, IsNotEmpty, MaxLength, ValidateIf } from 'class-validator';
import { Trim } from '../../common/transforms';
import { BusinessStatus } from '../entities/business.entity';

/** Lo que decide quien administra Reservanza después de revisar un negocio. */
export class ReviewBusinessDto {
  @IsEnum(BusinessStatus, { message: 'Elige qué hacer con el negocio' })
  status: BusinessStatus;

  /** Sin aprobarlo, su dueño tiene que saber por qué. */
  @ValidateIf(
    ({ status }: ReviewBusinessDto) => status !== BusinessStatus.ACTIVE,
  )
  @Trim()
  @IsNotEmpty({ message: 'Escribe la razón, para que el dueño la vea' })
  @MaxLength(300, { message: 'Escribe la razón en máximo 300 letras' })
  note?: string;
}
