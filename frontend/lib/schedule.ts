import { addDays, dayKey, minuteOf, startOfDay, weekdayOf } from './format';
import { holidayOf } from './holidays';
import type { Business, DayHours } from './types/api';

/*
 * Un negocio puede cerrar después de medianoche. Lo que pasa a la 1 a. m. del
 * sábado es de la jornada del viernes: su horario, su precio y su agenda.
 */

const DAY_MINUTES = 24 * 60;
/** Lo más tarde que cierra un día: las 5 a. m. del siguiente. */
export const LATEST_CLOSE = DAY_MINUTES + 5 * 60;

export type Schedule = Pick<Business, 'openingHours' | 'hasHolidayHours' | 'holidayHours'>;

const hoursOn = (business: Schedule, day: string): DayHours =>
  business.hasHolidayHours && holidayOf(day)
    ? business.holidayHours
    : business.openingHours[weekdayOf(day)];

/** Las horas en que se podría empezar ese día si nada estuviera ocupado, y que no han pasado. */
export function startsOf(
  business: Schedule,
  day: string,
  { every, lasts }: { every: number; lasts: number },
): string[] {
  const hours = hoursOn(business, day);
  if (!hours) return [];
  const count = Math.max(0, Math.floor((hours.close - lasts - hours.open) / every) + 1);
  const midnight = Date.parse(startOfDay(day));
  const now = Date.now();
  return Array.from({ length: count }, (_, i) => midnight + (hours.open + i * every) * 60_000)
    .filter((start) => start > now)
    .map((start) => new Date(start).toISOString());
}

/** De qué jornada es una hora para el negocio. */
export function workdayOf(business: Schedule, iso: string | Date): string {
  const day = dayKey(iso);
  const before = addDays(day, -1);
  const close = hoursOn(business, before)?.close ?? 0;
  return minuteOf(new Date(iso).toISOString(), before) < close ? before : day;
}

/** Si las primeras horas libres son de la jornada en curso. */
export const isToday = (business: Schedule, [first]: { startTime: string }[]): boolean =>
  workdayOf(business, first.startTime) === workdayOf(business, new Date());
