import { registerDecorator, ValidationOptions } from 'class-validator';
import { DAY_MINUTES } from '../../common/time';

const isMinute = (value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 0 &&
  (value as number) <= DAY_MINUTES;

function isDayHours(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== 'object') return false;
  const { open, close, ...rest } = value as Record<string, unknown>;
  return (
    isMinute(open) &&
    isMinute(close) &&
    open < close &&
    Object.keys(rest).length === 0
  );
}

/** Siete días (0 = domingo), cada uno con su horario o null; al menos uno abre. */
export function IsOpeningHours(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isOpeningHours',
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) =>
          Array.isArray(value) &&
          value.length === 7 &&
          value.every(isDayHours) &&
          value.some((day) => day !== null),
        defaultMessage: () =>
          'Abre al menos un día y revisa que cierre después de abrir',
      },
    });
}
