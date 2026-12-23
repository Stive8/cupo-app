import { holidayOf } from '../common/holidays';
import {
  addDays,
  atMinute,
  DAY_MINUTES,
  dayOf,
  Range,
  weekdayOf,
} from '../common/time';
import type { Business, DayHours } from './entities/business.entity';

/*
 * Un negocio puede cerrar después de medianoche. Lo que pasa a la 1 a. m. del
 * sábado es de la jornada del viernes: su horario, su precio y su agenda.
 */

export type Schedule = Pick<
  Business,
  'openingHours' | 'nightStartsAt' | 'hasHolidayHours' | 'holidayHours'
>;

/** Horario de esa jornada; null si no abre. */
export const hoursOn = (business: Schedule, day: string): DayHours =>
  business.hasHolidayHours && holidayOf(day)
    ? business.holidayHours
    : business.openingHours[weekdayOf(day)];

/** Sábados, domingos y festivos. */
export const isWeekendRate = (day: string): boolean =>
  [0, 6].includes(weekdayOf(day)) || holidayOf(day) !== null;

/** Minutos de la madrugada que todavía son de la jornada anterior. */
const spillInto = (business: Schedule, day: string): number =>
  Math.max(0, (hoursOn(business, addDays(day, -1))?.close ?? 0) - DAY_MINUTES);

/** De qué día es una hora para el negocio. */
export function workdayOf(business: Schedule, date: Date): string {
  const day = dayOf(date);
  return date < atMinute(day, spillInto(business, day))
    ? addDays(day, -1)
    : day;
}

/** Desde que termina la jornada anterior hasta que termina la de ese día. */
export function workdayRange(business: Schedule, day: string): Range {
  const next = addDays(day, 1);
  return {
    startTime: atMinute(day, spillInto(business, day)),
    endTime: atMinute(next, spillInto(business, next)),
  };
}

/** Si una noche se alarga hasta después de la hora de abrir al día siguiente. */
export function hasOverlappingDays({
  openingHours,
  hasHolidayHours,
  holidayHours,
}: Schedule): boolean {
  const runsInto = (night: DayHours, morning: DayHours) =>
    !!night && !!morning && night.close - DAY_MINUTES > morning.open;
  return (
    openingHours.some((hours, day) =>
      runsInto(hours, openingHours[(day + 1) % 7]),
    ) ||
    // Un festivo puede caer antes o después de cualquier día.
    (hasHolidayHours &&
      [...openingHours, holidayHours].some(
        (hours) =>
          runsInto(hours, holidayHours) || runsInto(holidayHours, hours),
      ))
  );
}
