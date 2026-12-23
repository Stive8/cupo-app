import {
  hoursOn,
  isWeekendRate,
  Schedule,
  workdayOf,
} from '../businesses/schedule';
import { StaffMember } from '../businesses/entities/staff-member.entity';
import { APPOINTMENT_STEP_MINUTES, MAX_TURNS } from '../common/constants';
import {
  atMinute,
  minuteFrom,
  overlaps,
  Range,
  weekdayOf,
} from '../common/time';
import { Service } from '../services/entities/service.entity';

export interface Turn {
  startTime: Date;
  endTime: Date;
  priceCents: number;
}

type Resource = Pick<
  Service,
  | 'durationMinutes'
  | 'priceCents'
  | 'nightPriceCents'
  | 'weekendPriceCents'
  | 'weekendNightPriceCents'
>;

/**
 * Lo que cuesta un turno que empieza en ese minuto de la jornada. Lo que no tenga
 * precio de fin de semana o de noche cobra el más parecido que sí.
 */
export function priceAt(
  business: Schedule,
  service: Resource,
  day: string,
  minute: number,
): number {
  const isNight =
    business.nightStartsAt !== null && minute >= business.nightStartsAt;
  const weekend = isWeekendRate(day)
    ? ((isNight ? service.weekendNightPriceCents : null) ??
      service.weekendPriceCents)
    : null;
  return (
    weekend ?? (isNight ? service.nightPriceCents : null) ?? service.priceCents
  );
}

/** Turnos seguidos desde que abre hasta el último que cabe antes de cerrar. */
export function turnsOfDay(
  business: Schedule,
  service: Resource,
  day: string,
): Turn[] {
  const hours = hoursOn(business, day);
  const turns: Turn[] = [];
  if (!hours) return turns;
  const { durationMinutes } = service;
  for (
    let minute = hours.open;
    minute + durationMinutes <= hours.close;
    minute += durationMinutes
  ) {
    turns.push({
      startTime: atMinute(day, minute),
      endTime: atMinute(day, minute + durationMinutes),
      priceCents: priceAt(business, service, day, minute),
    });
  }
  return turns;
}

/**
 * Reserva de uno o varios turnos seguidos: cada turno suma su precio, de día o
 * de noche. Null si no empieza en un turno del horario o no cabe antes de cerrar.
 */
export function quote(
  business: Schedule,
  service: Resource,
  startTime: Date,
  turns: number,
): { startTime: Date; endTime: Date; totalCents: number } | null {
  if (turns < 1 || turns > MAX_TURNS) return null;
  const all = turnsOfDay(business, service, workdayOf(business, startTime));
  const first = all.findIndex(
    (turn) => turn.startTime.getTime() === startTime.getTime(),
  );
  const chosen = all.slice(first, first + turns);
  if (first < 0 || chosen.length < turns) return null;
  return {
    startTime,
    endTime: chosen[chosen.length - 1].endTime,
    totalCents: chosen.reduce((sum, turn) => sum + turn.priceCents, 0),
  };
}

/** Las citas empiezan en minutos redondos, para que se puedan decir y leer. */
const ROUND_MINUTES = 5;

/** Horario de quien atiende ese día; null si el negocio no abre o descansa. */
export function hoursOf(
  business: Schedule,
  staffMember: Pick<StaffMember, 'daysOff'>,
  day: string,
) {
  return staffMember.daysOff.includes(weekdayOf(day))
    ? null
    : hoursOn(business, day);
}

/** Lo que queda de un rato después de quitarle los ocupados. */
export function subtract(range: Range, busy: Range[]): Range[] {
  let free = [range];
  for (const taken of busy) {
    free = free.flatMap((rest) =>
      overlaps(rest, taken)
        ? [
            { startTime: rest.startTime, endTime: taken.startTime },
            { startTime: taken.endTime, endTime: rest.endTime },
          ].filter(({ startTime, endTime }) => startTime < endTime)
        : [rest],
    );
  }
  return free;
}

/**
 * Cita con una persona: puede empezar en cualquier minuto redondo mientras quepa
 * en su horario. Null si no cabe. No revisa si está ocupada.
 */
export function quoteAppointment(
  business: Schedule,
  service: Resource,
  staffMember: Pick<StaffMember, 'daysOff'>,
  startTime: Date,
): { startTime: Date; endTime: Date; totalCents: number } | null {
  const day = workdayOf(business, startTime);
  const hours = hoursOf(business, staffMember, day);
  const minute = minuteFrom(day, startTime);
  const end = minute + service.durationMinutes;
  if (!hours || minute % ROUND_MINUTES !== 0) return null;
  if (minute < hours.open || end > hours.close) return null;
  return {
    startTime,
    endTime: atMinute(day, end),
    totalCents: priceAt(business, service, day, minute),
  };
}

/**
 * Horas que se ofrecen con una persona: cada media hora desde que abre, y también
 * justo cuando se desocupa, para que una cita corta no deje un hueco perdido.
 */
export function appointmentsOfDay(
  business: Schedule,
  service: Resource,
  staffMember: Pick<StaffMember, 'daysOff'>,
  day: string,
  busy: Range[],
): Turn[] {
  const hours = hoursOf(business, staffMember, day);
  if (!hours) return [];
  const free = subtract(
    {
      startTime: atMinute(day, hours.open),
      endTime: atMinute(day, hours.close),
    },
    busy,
  );
  const starts = new Set(
    free.map(
      ({ startTime }) =>
        Math.ceil(minuteFrom(day, startTime) / ROUND_MINUTES) * ROUND_MINUTES,
    ),
  );
  for (
    let minute = hours.open;
    minute < hours.close;
    minute += APPOINTMENT_STEP_MINUTES
  ) {
    starts.add(minute);
  }
  return [...starts]
    .sort((a, b) => a - b)
    .flatMap(
      (minute) =>
        quoteAppointment(
          business,
          service,
          staffMember,
          atMinute(day, minute),
        ) ?? [],
    )
    .filter((range) =>
      free.some(
        (gap) =>
          gap.startTime <= range.startTime && gap.endTime >= range.endTime,
      ),
    )
    .map(({ totalCents, ...range }) => ({ ...range, priceCents: totalCents }));
}
