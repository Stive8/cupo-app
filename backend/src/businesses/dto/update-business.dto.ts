import {
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
} from '@nestjs/mapped-types';
import { CreateBusinessDto } from './create-business.dto';

const NULLABLE = ['description', 'lat', 'lng', 'metadata'] as const;

export class UpdateBusinessDto extends IntersectionType(
  PartialType(OmitType(CreateBusinessDto, NULLABLE), {
    skipNullProperties: false,
  }),
  PickType(CreateBusinessDto, NULLABLE),
) {}
