import {
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
} from '@nestjs/mapped-types';
import { CreateBusinessDto } from './create-business.dto';

const NULLABLE = [
  'description',
  'phone',
  'lat',
  'lng',
  'metadata',
  'nightStartsAt',
] as const;

export class UpdateBusinessDto extends IntersectionType(
  PartialType(OmitType(CreateBusinessDto, [...NULLABLE, 'services'] as const), {
    skipNullProperties: false,
  }),
  PickType(CreateBusinessDto, NULLABLE),
) {}
