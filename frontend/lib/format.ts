// Todo Cupo opera en hora de Colombia, sin importar dónde corra el servidor
// ni en qué país esté el celular del cliente.
const TIME_ZONE = 'America/Bogota';
const UTC_OFFSET = '-05:00';

export function formatCents(cents: number, currency = 'COP'): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', {
    timeZone: TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDayHeading(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', {
    timeZone: TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function formatDayParts(iso: string): { weekday: string; day: string } {
  const date = new Date(iso);
  return {
    weekday: date
      .toLocaleDateString('es-CO', { timeZone: TIME_ZONE, weekday: 'short' })
      .replace('.', ''),
    day: date.toLocaleDateString('es-CO', { timeZone: TIME_ZONE, day: 'numeric' }),
  };
}

/** Día en Colombia como YYYY-MM-DD; sirve para agrupar y para <input type="date">. */
export function dayKey(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

export function groupByDay<T extends { startTime: string }>(items: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of [...items].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    const key = dayKey(item.startTime);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return Array.from(groups.entries());
}

/** Interpreta el valor de <input type="datetime-local"> como hora de Colombia. */
export function parseLocalDateTime(value: string): Date {
  return new Date(`${value}:00${UTC_OFFSET}`);
}
