'use client';

import { PlusIcon } from 'lucide-react';
import {
  dayKey,
  formatDuration,
  formatTimeRange,
  minuteOf,
  minutesBetween,
  plural,
  startOfDay,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BookingView, DayBoard, StaffDay, StaffRange } from '@/lib/types/api';
import { BookingCell, CELL, DayGrid, ONE_LINE_PX, TWO_LINES_PX, type CellStyle } from './day-grid';

/** Más alto que en canchas: aquí hay citas de quince minutos. */
const PX_PER_MINUTE = 1.8;
const TAP_STEP_MINUTES = 30;
const LABEL = { free: 'Libre', closed: 'Cerrado', past: 'Sin citas' };

/** El día de cada barbero, uno al lado del otro. */
export function StaffAgenda({
  board,
  bookings,
  today,
  now,
  onRange,
  onBooking,
  onMember,
}: {
  board: DayBoard;
  bookings: BookingView[];
  today: string;
  now: string;
  /** `tapped`: la hora que se tocó dentro del espacio. */
  onRange: (member: StaffDay, range: StaffRange, tapped: string) => void;
  onBooking: (booking: BookingView) => void;
  onMember: (member: StaffDay) => void;
}) {
  if (board.staff.length === 0) {
    return (
      <p className="rounded-xl bg-muted p-6">
        No hay quien atienda todavía. Agrega el primer barbero en “Mi negocio”.
      </p>
    );
  }
  return (
    <DayGrid
      day={board.day}
      today={today}
      now={now}
      pxPerMinute={PX_PER_MINUTE}
      columns={board.staff.map((member) => {
        const own = bookings.filter((booking) => booking.staffMemberId === member.id);
        return {
          key: member.id,
          name: member.name,
          note:
            own.length === 0 && !member.hours ? 'No atiende' : plural(own.length, 'cita', 'citas'),
          onOpen: member.isGone ? undefined : () => onMember(member),
          cells: [
            ...member.ranges.map((range) => ({
              ...range,
              key: range.startTime,
              render: (style: CellStyle) => (
                <RangeCell
                  key={range.startTime}
                  name={member.name}
                  range={range}
                  style={style}
                  onOpen={(tapped) => onRange(member, range, tapped)}
                />
              ),
            })),
            ...own.map((booking) => ({
              key: booking.id,
              startTime: booking.startTime,
              endTime: booking.endTime,
              render: (style: CellStyle) => (
                <BookingCell
                  key={booking.id}
                  booking={booking}
                  column={member.name}
                  detail={booking.status === 'pending' ? undefined : booking.serviceName}
                  style={style}
                  onOpen={() => onBooking(booking)}
                />
              ),
            })),
          ],
        };
      })}
    />
  );
}

function RangeCell({
  name,
  range,
  style,
  onOpen,
}: {
  name: string;
  range: StaffRange;
  style: CellStyle;
  onOpen: (tapped: string) => void;
}) {
  const label = LABEL[range.status];
  const minutes = minutesBetween(range);
  if (range.status === 'past') {
    return (
      <div style={style} className={cn(CELL, 'cursor-default bg-muted text-muted-foreground')}>
        {style.height > ONE_LINE_PX && label}
      </div>
    );
  }
  const isFree = range.status === 'free';
  return (
    <button
      type="button"
      style={style}
      aria-label={`${name}, ${formatTimeRange(range)}, ${label.toLowerCase()}`}
      onClick={({ detail, clientY, currentTarget }) => {
        // Con el teclado no hay un punto tocado: empieza donde empieza el espacio.
        if (detail === 0) return onOpen(range.startTime);
        const { bottom } = currentTarget.getBoundingClientRect();
        // Se mide desde abajo porque hoy el espacio puede empezar antes de lo que se ve.
        const left = (bottom - clientY) / PX_PER_MINUTE;
        const day = dayKey(range.startTime);
        const minute = minuteOf(range.endTime, day) - left;
        const rounded = Math.floor(minute / TAP_STEP_MINUTES) * TAP_STEP_MINUTES;
        const tapped = new Date(Date.parse(startOfDay(day)) + rounded * 60_000).toISOString();
        onOpen(tapped > range.startTime ? tapped : range.startTime);
      }}
      className={cn(
        CELL,
        isFree
          ? 'border-cupo-edge bg-cupo-soft text-muted-foreground transition-colors hover:border-foreground hover:bg-[#FFEDB3]'
          : 'bg-closed text-muted-foreground',
        style.height <= TWO_LINES_PX && 'py-0.5',
      )}
    >
      {style.height > ONE_LINE_PX && (
        <span
          className={cn(
            'flex w-full items-center justify-between font-bold',
            isFree && 'text-primary',
          )}
        >
          {label}
          {isFree && <PlusIcon className="size-4 shrink-0" aria-hidden="true" />}
        </span>
      )}
      {isFree && minutes >= 60 && style.height > TWO_LINES_PX && (
        <span className="block text-[13px]">{formatDuration(minutes)}</span>
      )}
    </button>
  );
}
