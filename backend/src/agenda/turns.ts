import { Business } from '../businesses/entities/business.entity';
import { MAX_TURNS } from '../common/constants';
import { atMinute, dayOf, weekdayOf } from '../common/time';
import { Service } from '../services/entities/service.entity';

export interface Turn {
  startTime: Date;
  endTime: Date;
  priceCents: number;
}

type Schedule = Pick<Business, 'openingHours' | 'nightStartsAt'>;
type Resource = Pick<
  Service,
  'durationMinutes' | 'priceCents' | 'nightPriceCents'
>;

/** Lo que cuesta un turno que empieza en ese minuto del día. */
export function priceAt(
  business: Schedule,
  service: Resource,
  minute: number,
): number {
  const isNight =
    business.nightStartsAt !== null && minute >= business.nightStartsAt;
  return isNight
    ? (service.nightPriceCents ?? service.priceCents)
    : service.priceCents;
}

/** Turnos seguidos desde que abre hasta el último que cabe antes de cerrar. */
export function turnsOfDay(
  business: Schedule,
  service: Resource,
  day: string,
): Turn[] {
  const hours = business.openingHours[weekdayOf(day)];
  const turns: Turn[] = [];
  if (!hours) return turns;
  const { durationMinutes } = service;
  for (
    let minute = hours.open;
    minute + durationMinutes <= hours.close;
    minute += durationMinutes
  ) {
    turns.push({
      startTime: atMinute(day, minute),
      endTime: atMinute(day, minute + durationMinutes),
      priceCents: priceAt(business, service, minute),
    });
  }
  return turns;
}

/**
 * Reserva de uno o varios turnos seguidos: cada turno suma su precio, de día o
 * de noche. Null si no empieza en un turno del horario o no cabe antes de cerrar.
 */
export function quote(
  business: Schedule,
  service: Resource,
  startTime: Date,
  turns: number,
): { startTime: Date; endTime: Date; totalCents: number } | null {
  if (turns < 1 || turns > MAX_TURNS) return null;
  const all = turnsOfDay(business, service, dayOf(startTime));
  const first = all.findIndex(
    (turn) => turn.startTime.getTime() === startTime.getTime(),
  );
  const chosen = all.slice(first, first + turns);
  if (first < 0 || chosen.length < turns) return null;
  return {
    startTime,
    endTime: chosen[chosen.length - 1].endTime,
    totalCents: chosen.reduce((sum, turn) => sum + turn.priceCents, 0),
  };
}
