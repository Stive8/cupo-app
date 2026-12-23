import { registerDecorator, ValidationOptions } from 'class-validator';
import { DAY_MINUTES, LATEST_CLOSE } from '../../common/time';

const isMinute = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

function isDayHours(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== 'object') return false;
  const { open, close, ...rest } = value as Record<string, unknown>;
  return (
    isMinute(open, DAY_MINUTES) &&
    isMinute(close, LATEST_CLOSE) &&
    open < close &&
    close - open <= DAY_MINUTES &&
    Object.keys(rest).length === 0
  );
}

const CLOSE_MESSAGE = 'revisa que cierre después de abrir';

/** Horario de un solo día, o null si no abre. */
export function IsDayHours(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isDayHours',
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) => value === undefined || isDayHours(value),
        defaultMessage: () => `En los festivos, ${CLOSE_MESSAGE}`,
      },
    });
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
        defaultMessage: () => `Abre al menos un día y ${CLOSE_MESSAGE}`,
      },
    });
}
