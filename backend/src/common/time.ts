import { APP_TIME_ZONE, APP_UTC_OFFSET, MAX_ADVANCE_DAYS } from './constants';

export const MINUTE_MS = 60_000;
export const DAY_MINUTES = 24 * 60;

/** Lo más tarde que cierra un día: las 5 a. m. del siguiente. */
export const LATEST_CLOSE = DAY_MINUTES + 5 * 60;

/** Día en Colombia como YYYY-MM-DD. */
export const dayOf = (date: Date): string =>
  date.toLocaleDateString('en-CA', { timeZone: APP_TIME_ZONE });

/** Instante en que empieza el día en Colombia, más unos minutos. */
export const atMinute = (day: string, minute: number): Date =>
  new Date(Date.parse(`${day}T00:00:00${APP_UTC_OFFSET}`) + minute * MINUTE_MS);

/** Minutos desde que empezó ese día en Colombia; más de 1440 si ya es otro. */
export const minuteFrom = (day: string, date: Date): number =>
  (date.getTime() - atMinute(day, 0).getTime()) / MINUTE_MS;

/** 0 = domingo … 6 = sábado. */
export const weekdayOf = (day: string): number =>
  new Date(`${day}T00:00:00Z`).getUTCDay();

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** El mismo día y hora de Colombia unos meses después; si no existe, el último del mes. */
export function addMonths(date: Date, months: number): Date {
  const day = dayOf(date);
  const minutes = minuteFrom(day, date);
  const month = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  month.setUTCMonth(month.getUTCMonth() + months + 1, 0);
  const last = month.toISOString().slice(0, 10);
  const same = last.slice(0, 8) + day.slice(8);
  return atMinute(same < last ? same : last, minutes);
}

/** Último día que un cliente puede reservar. */
export const lastBookableDay = (): string =>
  addDays(dayOf(new Date()), MAX_ADVANCE_DAYS);

export interface Range {
  startTime: Date;
  endTime: Date;
}

/** Dos rangos se cruzan si comparten tiempo; tocarse en el borde no cuenta. */
export const overlaps = (a: Range, b: Range): boolean =>
  a.startTime < b.endTime && a.endTime > b.startTime;
