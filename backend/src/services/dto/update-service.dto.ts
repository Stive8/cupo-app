import {
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
} from '@nestjs/mapped-types';
import { ServiceDataDto } from './create-service.dto';

const NULLABLE = [
  'kind',
  'nightPriceCents',
  'weekendPriceCents',
  'weekendNightPriceCents',
] as const;

export class UpdateServiceDto extends IntersectionType(
  PartialType(OmitType(ServiceDataDto, NULLABLE), {
    skipNullProperties: false,
  }),
  PickType(ServiceDataDto, NULLABLE),
) {}
