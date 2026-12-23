import { Action, HourTile } from '@/components/kit';
import { formatCents, formatTime } from '@/lib/format';
import { byPeriod } from '@/lib/turns';

/** Horas de un día por partes del día. El precio va arriba si es igual en todas. */
export function HourGrid({
  day,
  hours,
  selected,
  onSelect,
  onNextDay,
  hidePrice,
  empty = 'No quedan horas libres este día.',
}: {
  day: string;
  hours: { startTime: string; totalCents: number }[];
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
  return byPeriod(hours, day).map(({ name, hours: own }) => {
    const [{ totalCents }] = own;
    const samePrice = own.every((hour) => hour.totalCents === totalCents);
    return (
      <section key={name}>
        <h3 className="mb-2">
          <strong>{name}</strong>{' '}
          {samePrice && !hidePrice && (
            <span className="text-muted-foreground">{formatCents(totalCents)}</span>
          )}
        </h3>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-2">
          {own.map((hour) => (
            <HourTile
              key={hour.startTime}
              aria-pressed={hour.startTime === selected}
              onClick={() => onSelect(hour.startTime)}
            >
              {formatTime(hour.startTime)}
              {!samePrice && (
                <span className="mt-0.5 font-sans text-[13px]">
                  {formatCents(hour.totalCents)}
                </span>
              )}
            </HourTile>
          ))}
        </div>
      </section>
    );
  });
}
