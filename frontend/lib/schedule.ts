import { addDays, dayKey, minuteOf, weekdayOf } from './format';
import { holidayOf } from './holidays';
import type { Business, DayHours } from './types/api';

/*
 * Un negocio puede cerrar después de medianoche. Lo que pasa a la 1 a. m. del
 * sábado es de la jornada del viernes: su horario, su precio y su agenda.
 */

const DAY_MINUTES = 24 * 60;
/** Lo más tarde que cierra un día: las 5 a. m. del siguiente. */
export const LATEST_CLOSE = DAY_MINUTES + 5 * 60;

type Schedule = Pick<Business, 'openingHours' | 'hasHolidayHours' | 'holidayHours'>;

const hoursOn = (business: Schedule, day: string): DayHours =>
  business.hasHolidayHours && holidayOf(day)
    ? business.holidayHours
    : business.openingHours[weekdayOf(day)];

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
