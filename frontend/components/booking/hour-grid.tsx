import { Action, Chip } from '@/components/kit';
import { formatCents, formatTime } from '@/lib/format';
import { byPeriod } from '@/lib/turns';

/** Horas de un día en mañana, tarde y noche. El precio va arriba si es igual en todas. */
export function HourGrid({
  hours,
  selected,
  onSelect,
  onNextDay,
}: {
  hours: { startTime: string; totalCents: number }[];
  selected: string | null;
  onSelect: (startTime: string) => void;
  /** Para seguir de una vez cuando el día ya no tiene horas. */
  onNextDay?: () => void;
}) {
  if (hours.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted-foreground">No quedan horas libres este día.</p>
        {onNextDay && (
          <Action variant="secondary" onClick={onNextDay}>
            Ver el día siguiente
          </Action>
        )}
      </div>
    );
  }
  return byPeriod(hours).map(({ name, hours: own }) => {
    const [{ totalCents }] = own;
    const samePrice = own.every((hour) => hour.totalCents === totalCents);
    return (
      <section key={name}>
        <h3 className="mb-2">
          <strong>{name}</strong>{' '}
          {samePrice && <span className="text-muted-foreground">{formatCents(totalCents)}</span>}
        </h3>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-2">
          {own.map((hour) => (
            <Chip
              key={hour.startTime}
              selected={hour.startTime === selected}
              onClick={() => onSelect(hour.startTime)}
              className="min-h-12 px-1 leading-tight whitespace-nowrap"
            >
              {formatTime(hour.startTime)}
              {!samePrice && (
                <span className="block text-[13px] font-normal">
                  {formatCents(hour.totalCents)}
                </span>
              )}
            </Chip>
          ))}
        </div>
      </section>
    );
  });
}
