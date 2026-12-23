import { BadRequestException, ValidationError } from '@nestjs/common';

/** Cómo se llama cada dato para quien lo escribe. */
const LABELS: Record<string, string> = {
  name: 'el nombre',
  fullName: 'el nombre',
  customerName: 'el nombre',
  notes: 'la nota',
  description: 'la descripción',
  address: 'la dirección',
  email: 'el correo',
  password: 'la contraseña',
  turns: 'la cantidad de turnos',
  serviceIds: 'qué vas a reservar',
  serviceId: 'qué vas a reservar',
  staffMemberId: 'quién atiende',
  daysOff: 'los días de descanso',
  kind: 'el tipo',
  durationMinutes: 'la duración',
  priceCents: 'el precio',
  nightPriceCents: 'el precio de noche',
  weekendPriceCents: 'el precio de fin de semana',
  weekendNightPriceCents: 'el precio de noche del fin de semana',
  nightStartsAt: 'la hora en que empieza la noche',
  depositPercentage: 'el anticipo',
  directPayment: 'a dónde te pagan',
  holder: 'a nombre de quién está la cuenta',
  nequi: 'el Nequi',
  breb: 'la llave',
  amountCents: 'el valor',
  provider: 'la forma de pago',
  startTime: 'la hora',
  endTime: 'la hora final',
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
  const label = LABELS[property] ?? `el dato "${property}"`;
  return [
    'maxLength' in constraints && Object.keys(constraints).length === 1
      ? `Acorta ${label}: es muy largo`
      : `Revisa ${label}`,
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
