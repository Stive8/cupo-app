import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

/** Fecha real con forma YYYY-MM-DD ("2026-02-30" no pasa). */
export function IsDay(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isDay',
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            return false;
          }
          const time = Date.parse(`${value}T00:00:00Z`);
          return (
            !Number.isNaN(time) &&
            new Date(time).toISOString().slice(0, 10) === value
          );
        },
        defaultMessage: (args: ValidationArguments) =>
          `${args.property}: la fecha no es válida`,
      },
    });
}
