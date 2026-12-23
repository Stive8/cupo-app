import type { ReactNode } from 'react';
import { describeEvent, describeMove, whoAndWhen } from '@/lib/booking-history';
import type { BookingEvent } from '@/lib/types/api';

/** Qué pasó, quién lo hizo y cuándo. */
export function EventList<T extends BookingEvent>({
  events,
  about,
}: {
  events: T[];
  /** De qué reserva se trata, si la lista mezcla varias. */
  about?: (event: T) => ReactNode;
}) {
  return (
    <ol className="flex flex-col">
      {events.map((event) => (
        <li key={event.id} className="border-b py-3 last:border-b-0">
          <p className="font-semibold">{describeEvent(event)}</p>
          {describeMove(event).map((line) => (
            <p key={line}>{line}</p>
          ))}
          {about && <p>{about(event)}</p>}
          <p className="text-[15px] text-muted-foreground">{whoAndWhen(event)}</p>
        </li>
      ))}
    </ol>
  );
}
