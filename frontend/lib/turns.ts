import type { FreeTurn } from './types/api';

const MAX_TURNS = 3;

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
