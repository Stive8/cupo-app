import { dayKey, formatDay, minuteOf } from './format';
import type { FreeTurn } from './types/api';

export const MAX_TURNS = 3;
/** Días hacia adelante que un cliente puede reservar. */
export const MAX_ADVANCE_DAYS = 90;

export interface TurnLength {
  /** Cuántos turnos seguidos. */
  turns: number;
  startTime: string;
  endTime: string;
  totalCents: number;
}

/** Cuánto puede durar una reserva que empieza en `first`: uno, dos o tres turnos libres seguidos. */
export function lengthsFrom(first: FreeTurn, free: FreeTurn[]): TurnLength[] {
  const lengths: TurnLength[] = [];
  let next: FreeTurn | undefined = first;
  while (next && lengths.length < MAX_TURNS) {
    const last: TurnLength | undefined = lengths.at(-1);
    const { endTime, priceCents }: FreeTurn = next;
    lengths.push({
      turns: lengths.length + 1,
      startTime: first.startTime,
      endTime,
      totalCents: (last?.totalCents ?? 0) + priceCents,
    });
    next = free.find((turn) => turn.startTime === endTime);
  }
  return lengths;
}

/** Hora a la que se puede empezar, con las canchas que la tienen libre. */
export interface Hour {
  startTime: string;
  endTime: string;
  totalCents: number;
  serviceIds: string[];
}

export type FreeByCourt = { serviceId: string; turns: FreeTurn[] }[];

/** Las horas libres de cada persona para un servicio. */
export type FreeByStaff = { serviceId: string; staffMemberId: string; turns: FreeTurn[] }[];

/** Cada hora sale una vez, aunque la tengan libre varias personas. Null: con cualquiera. */
export function appointmentsOf(
  free: FreeByStaff,
  staffId: string | null,
): Omit<Hour, 'serviceIds'>[] {
  const turns = free
    .filter(({ staffMemberId }) => !staffId || staffMemberId === staffId)
    .flatMap((each) => each.turns);
  return [...new Map(turns.map((turn) => [turn.startTime, turn])).values()]
    .map(({ startTime, endTime, priceCents }) => ({ startTime, endTime, totalCents: priceCents }))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Cada hora sale una vez, aunque la tengan libre varias canchas. */
export function hoursOf(free: FreeByCourt, courtIds: string[], turns: number): Hour[] {
  const hours = new Map<string, Hour>();
  for (const { serviceId, turns: own } of free) {
    if (!courtIds.includes(serviceId)) continue;
    for (const first of own) {
      const length = lengthsFrom(first, own)[turns - 1];
      if (!length) continue;
      const { startTime, endTime, totalCents } = length;
      const hour = hours.get(startTime) ?? { startTime, endTime, totalCents, serviceIds: [] };
      hour.serviceIds.push(serviceId);
      hours.set(startTime, hour);
    }
  }
  return [...hours.values()].sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Cada cuánto puede empezar una cita. */
export const APPOINTMENT_STEP_MINUTES = 30;

const PERIODS = [
  ['Mañana', 0, 12],
  ['Tarde', 12, 18],
  ['Noche', 18, 24],
] as const;

/** Las horas de una jornada en mañana, tarde, noche y lo que siga después de medianoche. */
export function byPeriod<T extends { startTime: string }>(hours: T[], day: string) {
  const late = hours.filter(({ startTime }) => dayKey(startTime) > day);
  return [
    ...PERIODS.map(([name, from, to]) => ({
      name: name as string,
      hours: hours.filter(({ startTime }) => {
        const minute = minuteOf(startTime, day);
        return minute >= from * 60 && minute < to * 60;
      }),
    })),
    {
      name: late.length
        ? `Después de medianoche, ya ${formatDay(dayKey(late[0].startTime)).toLowerCase()}`
        : '',
      hours: late,
    },
  ].filter((period) => period.hours.length > 0);
}

/** El mismo redondeo a pesos que hace el servidor al crear la reserva. Cero si no pide anticipo. */
export function depositOf(totalCents: number, percentage: number): number {
  if (percentage === 0) return 0;
  const pesos = Math.round((totalCents * percentage) / 100 / 100);
  return Math.min(totalCents, Math.max(1, pesos) * 100);
}
