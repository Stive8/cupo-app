import { IsOptional, Matches } from 'class-validator';

export class SearchBusinessesQueryDto {
  /** Código DANE del municipio. */
  @IsOptional()
  @Matches(/^\d{5}$/, { message: 'La ciudad no es válida' })
  cityCode?: string;
}
