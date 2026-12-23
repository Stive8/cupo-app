import { CheckIcon } from 'lucide-react';
import { Action, HourTile } from '@/components/kit';
import { formatCents, formatClock, formatTime } from '@/lib/format';
import { byPeriod } from '@/lib/turns';

interface GridHour {
  startTime: string;
  endTime: string;
  totalCents: number;
}

/**
 * Horas de un día por partes del día. Las ocupadas se ven tachadas en su sitio, para saber cómo
 * está el día. El precio va arriba si es igual en todas.
 */
export function HourGrid({
  day,
  hours,
  allStarts = [],
  selected,
  onSelect,
  onNextDay,
  hidePrice,
  empty = 'No quedan horas libres este día.',
}: {
  day: string;
  hours: GridHour[];
  /** Todas las horas en que se podría empezar; las que no estén en `hours` salen ocupadas. */
  allStarts?: string[];
  selected: string | null;
  onSelect: (startTime: string) => void;
  /** Para seguir de una vez cuando el día ya no tiene horas. */
  onNextDay?: () => void;
  /** Cuando el precio no depende de la hora y ya se dijo. */
  hidePrice?: boolean;
  empty?: string;
}) {
  if (hours.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted-foreground">{empty}</p>
        {onNextDay && (
          <Action variant="secondary" onClick={onNextDay}>
            Ver el día siguiente
          </Action>
        )}
      </div>
    );
  }
  const chosen = hours.find(({ startTime }) => startTime === selected);
  const free = new Map(hours.map((hour) => [hour.startTime, hour]));
  const all = [...new Set([...allStarts, ...free.keys()])]
    .sort()
    .map((startTime) => ({ startTime, hour: free.get(startTime) }));

  return byPeriod(all, day).map(({ name, hours: own }) => {
    const prices = new Set(own.flatMap(({ hour }) => (hour ? [hour.totalCents] : [])));
    const samePrice = prices.size <= 1;
    return (
      <section key={name}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h3 className="titulo text-[17px] tracking-[-0.01em]">{name}</h3>
          {prices.size === 1 && !hidePrice && (
            <span className="text-muted-foreground">{formatCents([...prices][0])}</span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
          {own.map(({ startTime, hour }) => {
            if (!hour) {
              return (
                <span
                  key={startTime}
                  className="flex min-h-13 items-center justify-center rounded-hora bg-muted text-muted-foreground"
                >
                  <s aria-hidden="true">{formatClock(startTime)}</s>
                  <span className="sr-only">{formatTime(startTime)}, no disponible</span>
                </span>
              );
            }
            const isChosen = hour === chosen;
            // Lo que también queda apartado cuando se eligen varios turnos seguidos.
            const isInside = chosen && startTime > chosen.startTime && startTime < chosen.endTime;
            return (
              <HourTile
                key={startTime}
                aria-label={[formatTime(startTime), !samePrice && formatCents(hour.totalCents)]
                  .filter(Boolean)
                  .join(', ')}
                aria-pressed={isChosen}
                className={isInside ? 'bg-primary-hover text-white hover:bg-primary-hover' : ''}
                onClick={() => onSelect(startTime)}
              >
                <span className="flex items-center gap-1">
                  {isChosen && (
                    <CheckIcon className="size-4 text-cupo" strokeWidth={3} aria-hidden="true" />
                  )}
                  {formatClock(startTime)}
                </span>
                {!samePrice && (
                  <span className="mt-0.5 font-sans text-[13px] font-normal tracking-normal">
                    {formatCents(hour.totalCents)}
                  </span>
                )}
              </HourTile>
            );
          })}
        </div>
      </section>
    );
  });
}
