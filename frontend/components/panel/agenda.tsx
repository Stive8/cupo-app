'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDownIcon, ChevronRightIcon, LockIcon, LockOpenIcon, PlusIcon } from 'lucide-react';
import { setRefunded } from '@/app/panel/actions';
import { Action, Segmented } from '@/components/kit';
import { courtKind } from '@/lib/courts';
import {
  dayKey,
  formatCents,
  formatDuration,
  formatMinute,
  formatRelativeDay,
  formatTime,
  formatTimeRange,
  minuteOf,
  minutesBetween,
  plural,
} from '@/lib/format';
import { cn, groupBy } from '@/lib/utils';
import type {
  BoardTurn,
  BookingView,
  BusinessTasks,
  CustomerSummary,
  DayBoard,
  ManagedBusiness,
  Service,
} from '@/lib/types/api';
import { bookingLook } from './booking-look';
import { BookingSheet, type BookingMode } from './booking-sheet';
import { CourtSheet } from './court-sheet';
import { BookSheet, CloseDaySheet, ClosedSheet } from './turn-sheets';
import { useAutoRefresh } from './use-auto-refresh';
import { notify, useSubmit } from './use-submit';
import { WeekStrip } from '@/components/week-strip';

export type AgendaView = 'dia' | 'proximas';

type OpenSheet =
  | { type: 'turn'; service: Service; turn: BoardTurn }
  | { type: 'booking'; booking: BookingView; mode?: BookingMode }
  | { type: 'close'; service: Service | null }
  | { type: 'court'; service: Service };

interface AgendaProps {
  business: ManagedBusiness;
  view: AgendaView;
  board: DayBoard;
  /** Las del día, o las próximas según la vista. */
  bookings: BookingView[];
  tasks: BusinessTasks;
  customers: CustomerSummary[];
  /** Hora del servidor, para que lo pintado no dependa del reloj del celular. */
  now: string;
}

const VIEWS = [
  ['dia', 'Por día'],
  ['proximas', 'Próximas'],
] as const;

export function Agenda({ business, view, board, bookings, tasks, customers, now }: AgendaProps) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [day, selectDay] = useOptimistic(board.day);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  useAutoRefresh();

  const today = dayKey(now);
  const closeSheet = () => setSheet(null);

  function open(nextDay: string, nextView: AgendaView = 'dia') {
    startLoading(() => {
      selectDay(nextDay);
      const query = new URLSearchParams();
      if (nextDay !== today) query.set('dia', nextDay);
      if (nextView !== 'dia') query.set('ver', nextView);
      router.push(`/panel/${business.id}${query.size ? `?${query}` : ''}`, { scroll: false });
    });
  }

  const turns = board.services.flatMap((each) => each.turns);
  const free = turns.filter((turn) => turn.status === 'free').length;
  const closed = turns.filter((turn) => turn.status === 'closed').length;
  const balance = bookings.reduce(
    (total, each) => total + (each.status === 'pending' ? 0 : each.balanceCents),
    0,
  );
  const isBoard = view === 'dia';

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl leading-[1.15] font-semibold tracking-tight">
            {isBoard ? formatRelativeDay(day, today) : 'Próximas reservas'}
          </h1>
          {isBoard && (
            <p className="text-muted-foreground">
              {plural(bookings.length, 'reserva', 'reservas')} y{' '}
              {plural(free, 'turno libre', 'turnos libres')}
              {balance > 0 && `. Por cobrar: ${formatCents(balance)}`}
            </p>
          )}
        </div>
        <div className="flex flex-1 basis-75 flex-wrap items-center justify-between gap-3 sm:justify-end">
          <Segmented
            label="Cómo ver la agenda"
            value={view}
            options={VIEWS}
            onChange={(next) => open(board.day, next)}
          />
          {isBoard && day >= today && free + closed > 0 && (
            <Action
              variant="secondary"
              className="min-h-11 gap-2 px-3.5 sm:order-first"
              onClick={() => setSheet({ type: 'close', service: null })}
            >
              {free === 0 ? (
                <LockOpenIcon className="size-4.5" aria-hidden="true" />
              ) : (
                <LockIcon className="size-4.5" aria-hidden="true" />
              )}
              {free === 0 ? 'Abrir el día' : 'Cerrar el día'}
            </Action>
          )}
        </div>
      </div>

      {(day === today || !isBoard) && (
        <Tasks
          tasks={tasks}
          onCollect={(booking) => setSheet({ type: 'booking', booking, mode: 'collect' })}
        />
      )}

      {isBoard ? (
        <>
          <WeekStrip day={day} today={today} onChange={(next) => open(next)} />
          <div className={cn('transition-opacity', loading && 'opacity-50')} aria-busy={loading}>
            <Board
              key={board.day}
              board={board}
              bookings={bookings}
              now={now}
              onOpen={setSheet}
            />
          </div>
        </>
      ) : (
        <Upcoming bookings={bookings} today={today} onOpen={setSheet} />
      )}

      {sheet?.type === 'turn' && sheet.turn.status === 'free' && (
        <BookSheet
          businessId={business.id}
          service={sheet.service}
          turn={sheet.turn}
          turns={board.services.find((each) => each.service.id === sheet.service.id)?.turns ?? []}
          customers={customers}
          onClose={closeSheet}
        />
      )}
      {sheet?.type === 'turn' && sheet.turn.status === 'closed' && (
        <ClosedSheet
          businessId={business.id}
          service={sheet.service}
          turn={sheet.turn}
          onClose={closeSheet}
        />
      )}
      {sheet?.type === 'booking' && (
        <BookingSheet
          booking={sheet.booking}
          mode={sheet.mode}
          now={now}
          onClose={closeSheet}
          onMoved={(movedTo) => isBoard && open(movedTo)}
        />
      )}
      {sheet?.type === 'close' && (
        <CloseDaySheet
          businessId={business.id}
          board={board}
          service={sheet.service}
          onClose={closeSheet}
          onEdit={
            sheet.service ? () => setSheet({ type: 'court', service: sheet.service! }) : undefined
          }
        />
      )}
      {sheet?.type === 'court' && (
        <CourtSheet
          business={business}
          courts={board.services.map((each) => each.service)}
          court={sheet.service}
          onClose={closeSheet}
        />
      )}
    </>
  );
}

/** Lo que falta por hacer, con el botón para hacerlo. */
function Tasks({
  tasks,
  onCollect,
}: {
  tasks: BusinessTasks;
  onCollect: (booking: BookingView) => void;
}) {
  const { pending, error, submit } = useSubmit();
  if (tasks.collect.length + tasks.refund.length === 0) return null;

  const row = 'flex items-center justify-between gap-3 py-2';
  return (
    <section className="rounded-[14px] bg-[#FFF1DC] px-4.5 py-3.5 text-[#6B3D00]">
      <h2 className="font-heading text-lg font-semibold">Te falta</h2>
      {tasks.collect.map((booking) => (
        <div key={booking.id} className={row}>
          <p className="min-w-0">
            <strong className="text-foreground">{booking.customer?.fullName}</strong>
            <br />
            <span className="text-[15px]">
              {booking.serviceName}, {formatRelativeDay(dayKey(booking.startTime)).toLowerCase()},{' '}
              {formatTime(booking.startTime)}
            </span>
          </p>
          <Action className="shrink-0 px-4" onClick={() => onCollect(booking)}>
            Cobrar {formatCents(booking.balanceCents)}
          </Action>
        </div>
      ))}
      {tasks.refund.map((booking) => (
        <div key={booking.id} className={row}>
          <p className="min-w-0">
            <strong className="text-foreground">
              Devolver {formatCents(booking.refundCents)}
            </strong>
            <br />
            <span className="text-[15px]">
              A {booking.customer?.fullName}
              {booking.customer?.phone && `, ${booking.customer.phone.replace('+57', '')}`}
            </span>
          </p>
          <Action
            className="shrink-0 px-4"
            disabled={pending}
            onClick={() =>
              submit(
                () => setRefunded(booking.id, true),
                () => notify('Devolución anotada', () => setRefunded(booking.id, false)),
              )
            }
          >
            Ya lo devolví
          </Action>
        </div>
      ))}
      {error && (
        <p role="alert" className="font-semibold text-[#8A2508]">
          {error}
        </p>
      )}
    </section>
  );
}

const PX_PER_MINUTE = 1.2;
const GAP_PX = 4;
/** Alto mínimo para que quepa una o dos líneas en la casilla. */
const ONE_LINE_PX = 20;
const TWO_LINES_PX = 38;

function Board({
  board,
  bookings,
  now,
  onOpen,
}: {
  board: DayBoard;
  bookings: BookingView[];
  now: string;
  onOpen: (sheet: OpenSheet) => void;
}) {
  const [showPast, setShowPast] = useState(false);
  const isToday = board.day === dayKey(now);
  const cells = [...board.services.flatMap((each) => each.turns), ...bookings];
  const isVisible = (cell: { endTime: string }) => !isToday || showPast || cell.endTime > now;
  const visible = cells.filter(isVisible);

  if (board.services.length === 0) {
    return (
      <p className="rounded-xl bg-muted p-6">
        No tienes canchas todavía. Agrega la primera en “Mi negocio”.
      </p>
    );
  }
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

  const minute = (iso: string) => minuteOf(iso, board.day);
  const nowMinute = minute(now);
  const first = Math.min(...visible.map((cell) => minute(cell.startTime)));
  const from = Math.floor(Math.max(first, isToday && !showPast ? nowMinute : 0) / 60) * 60;
  const to = Math.min(24 * 60, Math.max(...visible.map((cell) => minute(cell.endTime))));
  const height = (to - from) * PX_PER_MINUTE;
  const hours = Array.from({ length: Math.ceil((to - from) / 60) }, (_, i) => from + i * 60);

  const place = (cell: { startTime: string; endTime: string }) => {
    const top = Math.max(minute(cell.startTime), from);
    return {
      top: (top - from) * PX_PER_MINUTE,
      height: (Math.min(minute(cell.endTime), to) - top) * PX_PER_MINUTE - GAP_PX,
    };
  };

  return (
    <>
      <div className="-mx-5 overflow-x-auto px-5 pb-1">
        <div className="flex gap-1.5" style={{ minWidth: 50 + board.services.length * 98 }}>
          <div className="w-12.5 shrink-0 pt-17" aria-hidden="true">
            <div className="relative" style={{ height }}>
              {hours.map((hour) => (
                <span
                  key={hour}
                  className="absolute text-[13px] leading-none whitespace-nowrap text-muted-foreground"
                  style={{ top: (hour - from) * PX_PER_MINUTE + 2 }}
                >
                  {formatMinute(hour).replace('.\u00a0m.', 'm')}
                </span>
              ))}
            </div>
          </div>
          {board.services.map(({ service, turns }) => (
            <div key={service.id} className="min-w-23 flex-1 basis-0">
              <button
                type="button"
                aria-label={`Opciones de ${service.name}`}
                onClick={() => onOpen({ type: 'close', service })}
                className="mb-2 flex h-15 w-full cursor-pointer flex-col justify-center gap-0.5 rounded-[10px] bg-accent px-2 text-left outline-none hover:bg-[#DDEBE2] focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="block truncate leading-tight font-bold">{service.name}</span>
                <span className="flex items-center justify-between gap-1 text-[13px] leading-tight text-muted-foreground">
                  <span className="truncate">{courtKind(service.kind).label}</span>
                  <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
                </span>
              </button>
              <div className="relative" style={{ height }}>
                {turns.filter(isVisible).map((turn) => (
                  <TurnCell
                    key={turn.startTime}
                    service={service}
                    turn={turn}
                    style={place(turn)}
                    onOpen={() => onOpen({ type: 'turn', service, turn })}
                  />
                ))}
                {bookings
                  .filter((each) => each.serviceId === service.id && isVisible(each))
                  .map((booking) => {
                    const look = bookingLook(booking);
                    return (
                      <button
                        key={booking.id}
                        type="button"
                        style={place(booking)}
                        onClick={() => onOpen({ type: 'booking', booking })}
                        aria-label={`${service.name}, ${formatTimeRange(booking)}, ${booking.customer?.fullName}, ${look.label}`}
                        className={cn(CELL, look.strong)}
                      >
                        <span className="block truncate font-bold">
                          {booking.customer?.fullName}
                        </span>
                        <span className="block text-[13px]">{look.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
      {toggle}
    </>
  );
}

const CELL =
  'absolute inset-x-0 flex cursor-pointer flex-col overflow-hidden rounded-lg border border-transparent px-1.5 py-1 text-left text-sm leading-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

function TurnCell({
  service,
  turn,
  style,
  onOpen,
}: {
  service: Service;
  turn: BoardTurn;
  style: { top: number; height: number };
  onOpen: () => void;
}) {
  const label = { free: 'Libre', closed: 'Cerrado', past: 'Sin reserva' }[turn.status];
  if (turn.status === 'past') {
    return (
      <div style={style} className={cn(CELL, 'cursor-default bg-[#F4F6F5] text-[#46534B]')}>
        {label}
      </div>
    );
  }
  return (
    <button
      type="button"
      style={style}
      onClick={onOpen}
      aria-label={`${service.name}, ${formatTimeRange(turn)}, ${label.toLowerCase()}`}
      className={cn(
        CELL,
        turn.status === 'free'
          ? 'border-[#AEBBB2] bg-background text-[#46534B] hover:border-foreground'
          : 'bg-[#E6EAE7] text-[#46534B]',
      )}
    >
      {style.height > ONE_LINE_PX && (
        <span
          className={cn(
            'flex items-center justify-between font-bold',
            turn.status === 'free' && 'text-primary',
          )}
        >
          {label}
          {turn.status === 'free' && <PlusIcon className="size-4 shrink-0" aria-hidden="true" />}
        </span>
      )}
      {turn.status === 'free' && style.height > TWO_LINES_PX && (
        <span className="block text-[13px]">{formatCents(turn.priceCents)}</span>
      )}
    </button>
  );
}

function Upcoming({
  bookings,
  today,
  onOpen,
}: {
  bookings: BookingView[];
  today: string;
  onOpen: (sheet: OpenSheet) => void;
}) {
  if (bookings.length === 0) {
    return (
      <p className="text-lg text-muted-foreground">
        Todavía no tienes reservas. Si alguien te llama, toca un turno libre en la agenda y
        apártalo a su nombre.
      </p>
    );
  }
  return [...groupBy(bookings, (booking) => dayKey(booking.startTime))].map(([day, list]) => (
    <section key={day}>
      <h2 className="border-b border-foreground pb-2 font-heading text-xl font-semibold">
        {formatRelativeDay(day, today)}
      </h2>
      {list.map((booking) => {
        const look = bookingLook(booking);
        return (
          <button
            key={booking.id}
            type="button"
            onClick={() => onOpen({ type: 'booking', booking })}
            className="flex min-h-16 w-full cursor-pointer items-center gap-2.5 border-b py-3.5 text-left outline-none hover:bg-muted/60 focus-visible:bg-accent"
          >
            <span className="w-20 shrink-0 font-bold">{formatTime(booking.startTime)}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{booking.customer?.fullName}</span>
              <span className="block text-[15px] text-muted-foreground">
                {booking.serviceName}, {formatDuration(minutesBetween(booking))}
              </span>
            </span>
            <span
              className={`shrink-0 rounded-md px-2.5 py-1 text-sm font-semibold whitespace-nowrap ${look.soft}`}
            >
              {look.label}
            </span>
            <ChevronRightIcon
              className="-mr-1 size-5 shrink-0 text-muted-foreground max-[374px]:hidden"
              aria-hidden="true"
            />
          </button>
        );
      })}
    </section>
  ));
}
