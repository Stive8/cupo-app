/** Lunes primero, como en un calendario. */
export const WEEK = [
  { day: 1, letter: 'L', name: 'lunes' },
  { day: 2, letter: 'M', name: 'martes' },
  { day: 3, letter: 'X', name: 'miércoles' },
  { day: 4, letter: 'J', name: 'jueves' },
  { day: 5, letter: 'V', name: 'viernes' },
  { day: 6, letter: 'S', name: 'sábados' },
  { day: 0, letter: 'D', name: 'domingos' },
];

const list = new Intl.ListFormat('es');

/** "Hace corte y barba. Descansa los lunes". */
export function describeStaff({
  skills,
  doesAll,
  daysOff,
}: {
  skills: string[];
  doesAll: boolean;
  daysOff: number[];
}): string {
  const off = WEEK.filter(({ day }) => daysOff.includes(day)).map(({ name }) => name);
  return [
    doesAll ? 'Hace todo' : `Hace ${list.format(skills.map((skill) => skill.toLowerCase()))}`,
    off.length > 0 && `Descansa los ${list.format(off)}`,
  ]
    .filter(Boolean)
    .join('. ');
}

export const joinNames = (names: string[]) => list.format(names);
