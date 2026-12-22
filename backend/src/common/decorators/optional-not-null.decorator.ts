import { ValidateIf } from 'class-validator';

/** Como @IsOptional(), pero rechaza null: la columna no lo admite. */
export const OptionalNotNull = () =>
  ValidateIf((_, value) => value !== undefined);
