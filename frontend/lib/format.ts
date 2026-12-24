// Todo Reservanza opera en hora de Colombia, sin importar dónde corra el servidor
// ni en qué país esté el celular del cliente.
const TIME_ZONE = 'America/Bogota';
const UTC_OFFSET = '-05:00';
const DAY_MS = 24 * 60 * 60 * 1000;

const date = (iso: string | Date, options: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleDateString('es-CO', { timeZone: TIME_ZONE, ...options });

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function formatCents(cents: number): string {
  const pesos = Math.abs(cents / 100).toLocaleString('es-CO', { maximumFractionDigits: 0 });
  return `${cents < 0 ? '−' : ''}$${pesos}`;
}

/** Lo que se escribe en un campo de precio, en pesos. */
export function parsePesos(text: string): number {
  return Number(text.replace(/\D/g, '').slice(0, 9));
}

export function formatPesosInput(pesos: number): string {
  return pesos ? pesos.toLocaleString('es-CO') : '';
}

/** Minuto del día como "6 p. m." o "6:30 p. m.". */
export function formatMinute(minute: number): string {
  const hour = Math.floor(minute / 60) % 24;
  const rest = Math.floor(minute % 60);
  const clock = `${hour % 12 || 12}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`;
  return `${clock}\u00a0${hour < 12 ? 'a' : 'p'}.\u00a0m.`;
}

/** Minutos desde la medianoche de `day` en Colombia. */
export function minuteOf(iso: string, day: string): number {
  return (Date.parse(iso) - Date.parse(startOfDay(day))) / 60_000;
}

export function formatTime(iso: string): string {
  return formatMinute(minuteOf(iso, dayKey(iso)));
}

export function formatTimeRange({ startTime, endTime }: { startTime: string; endTime: string }) {
  return `${formatTime(startTime)} a ${formatTime(endTime)}`;
}

/** La hora sola, "7:00", donde ya se dice si es mañana, tarde o noche. */
export function formatClock(iso: string): string {
  const minute = minuteOf(iso, dayKey(iso));
  return `${Math.floor(minute / 60) % 12 || 12}:${String(minute % 60).padStart(2, '0')}`;
}

/** "7 a 9 p. m.", para títulos; si cambia de mañana a tarde, "11 a. m. a 1 p. m.". */
export function formatShortRange({ startTime, endTime }: { startTime: string; endTime: string }) {
  const [start, end] = [formatTime(startTime), formatTime(endTime)];
  const half = (time: string) => time.slice(time.indexOf('\u00a0'));
  return `${half(start) === half(end) ? start.slice(0, start.indexOf('\u00a0')) : start} a ${end}`;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, rest && `${rest}${hours ? '' : ' min'}`].filter(Boolean).join(' ');
}

export function minutesBetween({ startTime, endTime }: { startTime: string; endTime: string }) {
  return (Date.parse(endTime) - Date.parse(startTime)) / 60_000;
}

/** Día en Colombia como YYYY-MM-DD. */
export function dayKey(iso: string | Date): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

export function startOfDay(day: string): string {
  return new Date(`${day}T00:00:00${UTC_OFFSET}`).toISOString();
}

export function addDays(day: string, days: number): string {
  return dayKey(new Date(Date.parse(startOfDay(day)) + days * DAY_MS));
}

/** 0 es domingo. */
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(startOfDay(to)) - Date.parse(startOfDay(from))) / DAY_MS);
}

export function isDay(value: string | undefined): value is string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  // "2027-02-31" no existe, aunque algunos navegadores lo pasen a marzo.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value!);
}

export function isMonth(value: string | undefined): value is string {
  return /^20\d{2}-(0[1-9]|1[0-2])$/.test(value ?? '');
}

/** "Martes 22"; con el mes si no es el actual. */
export function formatDay(day: string, today = dayKey(new Date())): string {
  const at = startOfDay(day);
  const name = `${date(at, { weekday: 'long' })} ${date(at, { day: 'numeric' })}`;
  const month = day.slice(0, 7) === today.slice(0, 7) ? '' : ` de ${date(at, { month: 'long' })}`;
  return capitalize(name + month);
}

/** "Hoy, martes 22", "Mañana, miércoles 23" o "Jueves 24". */
export function formatRelativeDay(day: string, today = dayKey(new Date())): string {
  const label = formatDay(day, today);
  const prefix = { 0: 'Hoy', 1: 'Mañana', [-1]: 'Ayer' }[daysBetween(today, day)];
  return prefix ? `${prefix}, ${label.toLowerCase()}` : label;
}

export function formatDayParts(day: string): { weekday: string; number: string } {
  const at = startOfDay(day);
  return {
    weekday: capitalize(date(at, { weekday: 'short' }).replace('.', '')),
    number: date(at, { day: 'numeric' }),
  };
}

/** "jueves". */
export function formatWeekday(iso: string): string {
  return date(iso, { weekday: 'long' });
}

export function formatMonth(day: string): string {
  return date(startOfDay(day), { month: 'long' });
}

/** "Noviembre de 2026", a partir de "2026-11". */
export function formatMonthYear(month: string): string {
  return capitalize(`${formatMonth(`${month}-01`)} de ${month.slice(0, 4)}`);
}

/** Suma meses a un "YYYY-MM". */
export function addMonths(month: string, count: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

/** "viernes 25 a las 6 p. m.", para seguir una frase. */
export function formatMoment(iso: string): string {
  return `${formatDay(dayKey(iso)).toLowerCase()} a las ${formatTime(iso)}`;
}

/** "22 de enero de 2027". */
export function formatDate(iso: string): string {
  return date(iso, { day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  return `${formatDay(dayKey(iso))}, ${formatTime(iso)}`;
}

/** Celular colombiano mientras se escribe: "300 123 4567". */
export function formatPhone(text: string): string {
  const digits = text
    .replace(/\D/g, '')
    .replace(/^57(?=3\d{9})/, '')
    .slice(0, 10);
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean).join(' ');
}

export function isPhone(text: string): boolean {
  return /^3\d{9}$/.test(text.replace(/\D/g, ''));
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Sin tildes ni mayúsculas, para buscar. */
export function plainText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Solo evita errores de escritura; que sea suyo se comprueba con el código. */
export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

export const PHONE_PROBLEM = 'Escribe un celular de 10 dígitos que empiece por 3';
export const EMAIL_PROBLEM = 'Escribe un correo válido, como nombre@correo.com';
