import { addDays, weekdayOf } from './format';

// Copia de backend/src/common/holidays.ts: allá se cobra con esta lista y aquí se muestra.

/** Festivos con fecha fija, como MM-DD. */
const FIXED: Record<string, string> = {
  '01-01': 'Año Nuevo',
  '05-01': 'Día del Trabajo',
  '07-20': 'Día de la Independencia',
  '08-07': 'Batalla de Boyacá',
  '12-08': 'Inmaculada Concepción',
  '12-25': 'Navidad',
};

/** Los que la ley pasa al lunes siguiente si no caen en lunes. */
const MOVED_TO_MONDAY: Record<string, string> = {
  '01-06': 'Reyes Magos',
  '03-19': 'San José',
  '06-29': 'San Pedro y San Pablo',
  '08-15': 'Asunción de la Virgen',
  '10-12': 'Día de la Raza',
  '11-01': 'Todos los Santos',
  '11-11': 'Independencia de Cartagena',
};

/** Los que dependen de la Semana Santa: días después del domingo de Pascua. */
const FROM_EASTER: [number, string][] = [
  [-3, 'Jueves Santo'],
  [-2, 'Viernes Santo'],
  [43, 'Ascensión del Señor'],
  [64, 'Corpus Christi'],
  [71, 'Sagrado Corazón'],
];

/** Domingo de Pascua, con el cálculo gregoriano de siempre. */
function easterOf(year: number): string {
  const a = year % 19;
  const century = Math.floor(year / 100);
  const c = year % 100;
  const g = Math.floor((8 * century + 13) / 25);
  const h = (19 * a + century - Math.floor(century / 4) - g + 15) % 30;
  const l = (32 + 2 * (century % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const days = h + l - 7 * m + 114;
  const month = String(Math.floor(days / 31)).padStart(2, '0');
  return `${year}-${month}-${String((days % 31) + 1).padStart(2, '0')}`;
}

const byYear = new Map<number, Map<string, string>>();

function holidaysOf(year: number): Map<string, string> {
  const known = byYear.get(year);
  if (known) return known;
  const easter = easterOf(year);
  const holidays = new Map([
    ...FROM_EASTER.map(
      ([days, name]) => [addDays(easter, days), name] as const,
    ),
    ...Object.entries(MOVED_TO_MONDAY).map(([date, name]) => {
      const day = `${year}-${date}`;
      return [addDays(day, (8 - weekdayOf(day)) % 7), name] as const;
    }),
    ...Object.entries(FIXED).map(
      ([date, name]) => [`${year}-${date}`, name] as const,
    ),
  ]);
  byYear.set(year, holidays);
  return holidays;
}

/** Nombre del festivo de Colombia que cae ese día; null si no es festivo. */
export const holidayOf = (day: string): string | null =>
  holidaysOf(Number(day.slice(0, 4))).get(day) ?? null;
