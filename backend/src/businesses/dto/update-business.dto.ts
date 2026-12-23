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
  'holidayHours',
  'directPayment',
] as const;

export class UpdateBusinessDto extends IntersectionType(
  PartialType(
    OmitType(CreateBusinessDto, [
      ...NULLABLE,
      'vertical',
      'services',
      'staff',
    ] as const),
    { skipNullProperties: false },
  ),
  PickType(CreateBusinessDto, NULLABLE),
) {}
