import { BadRequestException, ValidationError } from '@nestjs/common';

/** Cómo se llama cada dato para quien lo escribe. */
const LABELS: Record<string, string> = {
  name: 'El nombre',
  fullName: 'El nombre',
  customerName: 'El nombre',
  notes: 'La nota',
  description: 'La descripción',
  address: 'La dirección',
  email: 'El correo',
  password: 'La contraseña',
  turns: 'La cantidad de turnos',
  serviceIds: 'La cancha',
  serviceId: 'La cancha',
  kind: 'El tipo de cancha',
  durationMinutes: 'La duración',
  priceCents: 'El precio',
  nightPriceCents: 'El precio de noche',
  nightStartsAt: 'La hora en que empieza la noche',
  depositPercentage: 'El anticipo',
  amountCents: 'El valor',
  provider: 'La forma de pago',
  startTime: 'La hora',
  endTime: 'La hora final',
};

/** Los mensajes que trae class-validator están en inglés y nombran el campo. */
const isDefault = (property: string, message: string): boolean =>
  message.startsWith(`${property} `) ||
  message.startsWith('each value in ') ||
  message.startsWith(`property ${property} `);

function describe({ property, constraints = {} }: ValidationError): string[] {
  const own = Object.values(constraints).filter(
    (message) => !isDefault(property, message),
  );
  if (own.length > 0) return own;
  if ('whitelistValidation' in constraints) {
    return [`No se esperaba el dato "${property}"`];
  }
  const label = LABELS[property] ?? `El dato "${property}"`;
  return [
    'maxLength' in constraints && Object.keys(constraints).length === 1
      ? `${label} es demasiado largo`
      : `${label} falta o no es válido`,
  ];
}

const collect = (errors: ValidationError[]): string[] =>
  errors.flatMap((error) => [
    ...(error.constraints ? describe(error) : []),
    ...collect(error.children ?? []),
  ]);

/** Todo lo que está mal en lo enviado, en español y sin repetir. */
export const validationException = (errors: ValidationError[]) =>
  new BadRequestException([...new Set(collect(errors))]);
