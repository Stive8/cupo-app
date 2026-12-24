import { formatTime, plural } from '@/lib/format';
import type { DayOutline } from '@/lib/types/api';
import { cn } from '@/lib/utils';

const HOUR_MS = 60 * 60 * 1000;

/** Se distinguen por la forma, no solo por el color: bloque si hay espacio, raya si no. */
const LOOK = {
  free: 'h-4.5 rounded bg-cupo',
  busy: 'h-1 rounded-full bg-busy',
  past: 'h-1 rounded-full bg-border',
};

/** El día completo de un negocio, de un vistazo. */
export function DayStrip({ day: { startTime, hours } }: { day: DayOutline }) {
  const free = hours.filter((hour) => hour === 'free').length;
  const opens = formatTime(startTime);
  const closes = formatTime(new Date(Date.parse(startTime) + hours.length * HOUR_MS).toISOString());
  return (
    <div
      role="img"
      aria-label={`Abre de ${opens} a ${closes}, con espacio en ${plural(free, 'hora', 'horas')}`}
    >
      <div className="flex h-4.5 items-center gap-[3px]">
        {hours.map((hour, i) => (
          <span key={i} className={cn('min-w-0 flex-1', LOOK[hour])} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-sm text-muted-foreground">
        <span>{opens}</span>
        <span>{closes}</span>
      </div>
    </div>
  );
}

export function DayStripLegend() {
  return (
    <p className="flex gap-3.5 text-[15px] text-muted-foreground" aria-hidden="true">
      <span className="flex items-center gap-1.5">
        <span className="h-3.5 w-3 rounded bg-cupo" />
        Libre
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-1 w-3 rounded-full bg-busy" />
        Ocupado
      </span>
    </p>
  );
}
