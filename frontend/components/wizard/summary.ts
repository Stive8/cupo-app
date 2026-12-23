import { courtKind } from '@/lib/courts';
import { formatCents, formatDuration, formatMinute } from '@/lib/format';
import { joinNames, WEEK } from '@/lib/staff-text';
import type { Business, DayHours } from '@/lib/types/api';
import { groupBy } from '@/lib/utils';
import { DAY_NAMES, WEEKDAYS, type Draft, type ServiceDraft } from './draft';

const describe = (day: DayHours) =>
  day ? `${formatMinute(day.open)} a ${formatMinute(day.close)}` : 'cerrado';

/** "Lunes cerrado, Martes a domingos 6 a. m. a 11 p. m.": junta los días seguidos que son iguales. */
export function summarizeHours({
  openingHours: hours,
  hasHolidayHours,
  holidayHours,
}: Pick<Business, 'openingHours' | 'hasHolidayHours' | 'holidayHours'>): string {
  const runs: number[][] = [];
  for (const day of [...WEEKDAYS, 6, 0]) {
    const run = runs.at(-1);
    if (run && JSON.stringify(hours[run[0]]) === JSON.stringify(hours[day])) run.push(day);
    else runs.push([day]);
  }
  const week = runs.map((days) => {
      const last = DAY_NAMES[days[days.length - 1]].toLowerCase();
      const label = DAY_NAMES[days[0]] + (days.length > 1 ? ` a ${last}` : '');
      return `${label} ${describe(hours[days[0]])}`;
    });
  return [...week, ...(hasHolidayHours ? [`Festivos ${describe(holidayHours)}`] : [])].join(', ');
}

export function summarizePrices(draft: Draft): string {
  return [...groupBy(draft.courts, (court) => court.group).values()]
    .map(([court]) => {
      const night = draft.hasNightPrice
        ? ` (${formatCents(court.nightPrice * 100)} desde las ${formatMinute(draft.nightStartsAt)})`
        : '';
      const weekend = draft.hasWeekendPrice
        ? `. Fines de semana y festivos ${formatCents(court.weekendPrice * 100)}${
            draft.hasNightPrice ? ` y ${formatCents(court.weekendNightPrice * 100)} de noche` : ''
          }`
        : '';
      return `${courtKind(court.kind).label} ${formatCents(court.price * 100)}${night}${weekend}`;
    })
    .join(draft.hasWeekendPrice ? '. ' : ', ');
}

export const describeDeposit = (percentage: number, isDirect: boolean) =>
  percentage === 0
    ? 'Sin anticipo'
    : isDirect
      ? `${percentage}% al reservar, directo a tu cuenta`
      : `Sin anticipo por ahora. Para pedir el ${percentage}% falta decir a dónde te lo pagan`;

export const summarizeServices = (services: ServiceDraft[]) =>
  services
    .map(
      ({ name, durationMinutes, price }) =>
        `${name}, ${formatDuration(durationMinutes)}, ${formatCents(price * 100)}`,
    )
    .join('. ');

export const summarizeStaff = ({ staff }: Pick<Draft, 'staff'>) =>
  staff
    .map(({ name, daysOff }) => {
      const off = WEEK.filter(({ day }) => daysOff.includes(day)).map((each) => each.name);
      return off.length ? `${name} (descansa los ${joinNames(off)})` : name;
    })
    .join(', ');
