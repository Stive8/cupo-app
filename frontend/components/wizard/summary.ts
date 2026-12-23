import { courtKind } from '@/lib/courts';
import { formatCents, formatDuration, formatMinute } from '@/lib/format';
import { joinNames, WEEK } from '@/lib/staff-text';
import type { DayHours } from '@/lib/types/api';
import { groupBy } from '@/lib/utils';
import { DAY_NAMES, WEEKDAYS, type Draft, type ServiceDraft } from './draft';

/** "Lunes cerrado, Martes a domingos 6 a. m. a 11 p. m.": junta los días seguidos que son iguales. */
export function summarizeHours(hours: DayHours[]): string {
  const runs: number[][] = [];
  for (const day of [...WEEKDAYS, 6, 0]) {
    const run = runs.at(-1);
    if (run && JSON.stringify(hours[run[0]]) === JSON.stringify(hours[day])) run.push(day);
    else runs.push([day]);
  }
  return runs
    .map((days) => {
      const last = DAY_NAMES[days[days.length - 1]].toLowerCase();
      const label = DAY_NAMES[days[0]] + (days.length > 1 ? ` a ${last}` : '');
      const day = hours[days[0]];
      return `${label} ${day ? `${formatMinute(day.open)} a ${formatMinute(day.close)}` : 'cerrado'}`;
    })
    .join(', ');
}

export function summarizePrices(draft: Draft): string {
  return [...groupBy(draft.courts, (court) => court.group).values()]
    .map(([court]) => {
      const night = draft.hasNightPrice
        ? ` (${formatCents(court.nightPrice * 100)} desde las ${formatMinute(draft.nightStartsAt)})`
        : '';
      return `${courtKind(court.kind).label} ${formatCents(court.price * 100)}${night}`;
    })
    .join(', ');
}

export const describeDeposit = (percentage: number) =>
  percentage === 0 ? 'Sin anticipo' : `${percentage}% al reservar`;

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
