'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { Action } from '@/components/kit';
import { formatMinute, formatTimeRange, minuteOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BookingView } from '@/lib/types/api';
import { bookingLook } from './booking-look';

const GAP_PX = 4;
/** Alto mínimo para que quepa una o dos líneas en la casilla. */
export const ONE_LINE_PX = 20;
export const TWO_LINES_PX = 38;

export const CELL =
  'absolute inset-x-0 flex cursor-pointer flex-col overflow-hidden rounded-hora px-2 py-1 lg:px-3 lg:py-1.5 text-left text-sm leading-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

export interface CellStyle extends CSSProperties {
  top: number;
  height: number;
}

interface Cell {
  key: string;
  startTime: string;
  endTime: string;
  render: (style: CellStyle) => ReactNode;
}

export interface DayColumn {
  key: string;
  name: string;
  note: string;
  /** Qué se puede hacer con toda la columna; sin esto, el nombre no se toca. */
  onOpen?: () => void;
  cells: Cell[];
}

/** El día por horas, con una columna por cancha o por persona. */
export function DayGrid({
  day,
  today,
  now,
  columns,
  pxPerMinute,
}: {
  day: string;
  /** Jornada en la que va el negocio: pasada la medianoche puede seguir siendo ayer. */
  today: string;
  now: string;
  columns: DayColumn[];
  pxPerMinute: number;
}) {
  const [showPast, setShowPast] = useState(false);
  const isToday = day === today;
  const cells = columns.flatMap((column) => column.cells);
  const isVisible = (cell: Cell) => !isToday || showPast || cell.endTime > now;
  const visible = cells.filter(isVisible);

  if (cells.length === 0) {
    return (
      <p className="rounded-xl bg-muted p-6">
        Este día no abres. Para recibir reservas, cambia el horario en “Mi negocio”.
      </p>
    );
  }

  const toggle = isToday && cells.some((cell) => cell.endTime <= now) && (
    <Action variant="link" onClick={() => setShowPast(!showPast)}>
      {showPast ? 'Ocultar horas pasadas' : 'Ver horas pasadas'}
    </Action>
  );
  if (visible.length === 0) {
    return (
      <>
        <p className="rounded-xl bg-muted p-6">Por hoy ya terminaron todos los turnos.</p>
        {toggle}
      </>
    );
  }

  const minute = (iso: string) => minuteOf(iso, day);
  const first = Math.min(...visible.map((cell) => minute(cell.startTime)));
  const from = Math.floor(Math.max(first, isToday && !showPast ? minute(now) : 0) / 60) * 60;
  const to = Math.max(...visible.map((cell) => minute(cell.endTime)));
  const height = (to - from) * pxPerMinute;
  const hours = Array.from({ length: Math.ceil((to - from) / 60) }, (_, i) => from + i * 60);

  const place = (cell: Cell): CellStyle => {
    const top = Math.max(minute(cell.startTime), from);
    return {
      top: (top - from) * pxPerMinute,
      height: (Math.min(minute(cell.endTime), to) - top) * pxPerMinute - GAP_PX,
    };
  };

  return (
    <>
      <div className="-mx-5 overflow-x-auto px-5 pb-1">
        <div className="flex gap-1.5" style={{ minWidth: 50 + columns.length * 98 }}>
          <div className="w-12.5 shrink-0 pt-17" aria-hidden="true">
            <div className="relative" style={{ height }}>
              {hours.map((hour) => (
                <span
                  key={hour}
                  className="absolute text-[13px] leading-none whitespace-nowrap text-muted-foreground"
                  style={{ top: (hour - from) * pxPerMinute + 2 }}
                >
                  {formatMinute(hour).replace('.\u00a0m.', 'm')}
                </span>
              ))}
            </div>
          </div>
          {columns.map((column) => (
            <div key={column.key} className="min-w-23 flex-1 basis-0">
              <ColumnHeader name={column.name} note={column.note} onOpen={column.onOpen} />
              <div className="relative" style={{ height }}>
                {column.cells.filter(isVisible).map((cell) => cell.render(place(cell)))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {toggle}
    </>
  );
}

function ColumnHeader({ name, note, onOpen }: Pick<DayColumn, 'name' | 'note' | 'onOpen'>) {
  const box =
    'mb-2 flex h-15 w-full flex-col justify-center gap-0.5 border-b-2 border-foreground px-2 text-left lg:px-3';
  const content = (
    <>
      <span className="block truncate titulo text-[17px] leading-tight tracking-[-0.01em]">
        {name}
      </span>
      <span className="flex items-center justify-between gap-1 text-[13px] leading-tight text-muted-foreground">
        <span className="truncate">{note}</span>
        {onOpen && <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />}
      </span>
    </>
  );
  if (!onOpen) return <div className={box}>{content}</div>;
  return (
    <button
      type="button"
      aria-label={`Opciones de ${name}`}
      onClick={onOpen}
      className={cn(
        box,
        'cursor-pointer outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
      )}
    >
      {content}
    </button>
  );
}

/** Una reserva dentro de su columna. */
export function BookingCell({
  booking,
  column,
  detail,
  style,
  onOpen,
}: {
  booking: BookingView;
  /** Nombre de la columna, para quien no la ve. */
  column: string;
  /** Segunda línea; por defecto, si ya pagó o cuánto debe. */
  detail?: string;
  style: CellStyle;
  onOpen: () => void;
}) {
  const look = bookingLook(booking);
  const { fullName } = booking.customer;
  return (
    <button
      type="button"
      style={style}
      onClick={onOpen}
      aria-label={[column, formatTimeRange(booking), fullName, detail, look.label]
        .filter(Boolean)
        .join(', ')}
      className={cn(CELL, look.strong, style.height <= TWO_LINES_PX && 'py-0.5')}
    >
      <span className="block w-full truncate font-semibold">{fullName}</span>
      {style.height > ONE_LINE_PX + 12 && (
        <span className="block w-full truncate text-[13px]">{detail ?? look.label}</span>
      )}
    </button>
  );
}
