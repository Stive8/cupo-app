'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRightIcon, LockIcon, LockOpenIcon, PlusIcon } from 'lucide-react';
import { setRefunded } from '@/app/panel/actions';
import { Action, Segmented } from '@/components/kit';
import { bookedName } from '@/lib/booking-text';
import { courtKind } from '@/lib/courts';
import {
  dayKey,
  formatCents,
  formatDuration,
  formatRelativeDay,
  formatTime,
  formatTimeRange,
  minutesBetween,
  plural,
} from '@/lib/format';
import { workdayOf } from '@/lib/schedule';
import { cn, groupBy } from '@/lib/utils';
import type {
  BoardTurn,
  BookingView,
  BusinessTasks,
  CustomerSummary,
  DayBoard,
  ManagedBusiness,
  Service,
  StaffDay,
  StaffMember,
  StaffRange,
} from '@/lib/types/api';
import { hasStaff } from '@/lib/verticals';
import { StaffSheet } from './barbershop-catalog';
import { bookingLook } from './booking-look';
import { BookingSheet, type BookingMode } from './booking-sheet';
import { CourtSheet } from './court-sheet';
import { BookingCell, CELL, DayGrid, ONE_LINE_PX, TWO_LINES_PX, type CellStyle } from './day-grid';
import { StaffAgenda } from './staff-agenda';
import { BookAppointmentSheet, ClosedRangeSheet, CloseStaffSheet } from './staff-sheets';
import { BookSheet, CloseDaySheet, ClosedSheet } from './turn-sheets';
import { useAutoRefresh } from './use-auto-refresh';
import { notify, useSubmit } from './use-submit';
import { WeekStrip } from '@/components/week-strip';

export type AgendaView = 'dia' | 'proximas';

type OpenSheet =
  | { type: 'turn'; service: Service; turn: BoardTurn }
  | { type: 'booking'; booking: BookingView; mode?: BookingMode }
  | { type: 'close'; service: Service | null }
  | { type: 'court'; service: Service }
  | { type: 'free'; member: StaffDay; range: StaffRange; tapped: string }
  | { type: 'closed'; member: StaffDay; range: StaffRange }
  /** Null: todos. */
  | { type: 'closeStaff'; member: StaffDay | null }
  | { type: 'staff'; member: StaffMember };

interface AgendaProps {
  business: ManagedBusiness;
  view: AgendaView;
  board: DayBoard;
  /** Servicios y personas de la barbería; vacíos en canchas. */
  services: Service[];
  staff: StaffMember[];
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

export function Agenda({
  business,
  view,
  board,
  services,
  staff,
  bookings,
  tasks,
  customers,
  now,
}: AgendaProps) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [day, selectDay] = useOptimistic(board.day);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  useAutoRefresh();

  const today = workdayOf(business, now);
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

  const isStaffed = hasStaff(business);
  const turns = [
    ...board.services.flatMap((each) => each.turns),
    ...board.staff.flatMap((each) => each.ranges),
  ];
  const free = turns.filter((turn) => turn.status === 'free').length;
  const closed = turns.filter((turn) => turn.status === 'closed').length;
  const balance = bookings.reduce(
    (total, each) => total + (each.status === 'pending' ? 0 : each.balanceCents),
    0,
  );
  const isBoard = view === 'dia';

  function editStaff(day: StaffDay | null) {
    const member = staff.find(({ id }) => id === day?.id);
    return member && (() => setSheet({ type: 'staff', member }));
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="titulo-1">
            {isBoard ? formatRelativeDay(day, today) : 'Próximas reservas'}
          </h1>
          {isBoard && (
            <p className="text-muted-foreground">
              {isStaffed
                ? plural(bookings.length, 'cita', 'citas')
                : `${plural(bookings.length, 'reserva', 'reservas')} y ${plural(free, 'turno libre', 'turnos libres')}`}
              {balance > 0 && (
                <span className="xl:hidden">. Por cobrar: {formatCents(balance)}</span>
              )}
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
              onClick={() =>
                setSheet(
                  isStaffed
                    ? { type: 'closeStaff', member: null }
                    : { type: 'close', service: null },
                )
              }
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

      <div className="flex flex-col gap-5 xl:flex-row-reverse xl:items-start xl:gap-7">
        {/* A un lado cuando cabe; si no, antes de la agenda. */}
        <aside className="flex flex-col gap-6 empty:hidden xl:w-64 xl:shrink-0">
          {(day === today || !isBoard) && (
            <Tasks
              tasks={tasks}
              onAnswer={(booking) => setSheet({ type: 'booking', booking })}
              onCollect={(booking) => setSheet({ type: 'booking', booking, mode: 'collect' })}
            />
          )}
          {isBoard && balance > 0 && (
            <section className="hidden xl:block">
              <h2 className="titulo-3">Por cobrar este día</h2>
              <p className="titulo mt-1 text-[36px] leading-tight">{formatCents(balance)}</p>
              <p className="mt-1 text-muted-foreground">Toca una reserva para anotar el pago.</p>
            </section>
          )}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {isBoard ? (
            <>
              <WeekStrip day={day} today={today} onChange={(next) => open(next)} />
              <div
                className={cn('transition-opacity', loading && 'opacity-50')}
                aria-busy={loading}
              >
                {isStaffed ? (
                  <StaffAgenda
                    key={board.day}
                    board={board}
                    bookings={bookings}
                    today={today}
                    now={now}
                    onBooking={(booking) => setSheet({ type: 'booking', booking })}
                    onMember={(member) => setSheet({ type: 'closeStaff', member })}
                    onRange={(member, range, tapped) =>
                      setSheet(
                        range.status === 'free'
                          ? { type: 'free', member, range, tapped }
                          : { type: 'closed', member, range },
                      )
                    }
                  />
                ) : (
                  <Board
                    key={board.day}
                    board={board}
                    bookings={bookings}
                    today={today}
                    now={now}
                    onOpen={setSheet}
                  />
                )}
              </div>
            </>
          ) : (
            <Upcoming bookings={bookings} today={today} onOpen={setSheet} />
          )}
        </div>
      </div>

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
      {sheet?.type === 'free' && (
        <BookAppointmentSheet
          businessId={business.id}
          member={sheet.member}
          range={sheet.range}
          tapped={sheet.tapped}
          services={services}
          customers={customers}
          onClose={closeSheet}
        />
      )}
      {sheet?.type === 'closed' && (
        <ClosedRangeSheet
          businessId={business.id}
          member={sheet.member}
          range={sheet.range}
          onClose={closeSheet}
        />
      )}
      {sheet?.type === 'closeStaff' && (
        <CloseStaffSheet
          businessId={business.id}
          board={board}
          member={sheet.member}
          onClose={closeSheet}
          onEdit={editStaff(sheet.member)}
        />
      )}
      {sheet?.type === 'staff' && (
        <StaffSheet
          businessId={business.id}
          services={services}
          member={sheet.member}
          onClose={closeSheet}
        />
      )}
    </>
  );
}

/** Lo que falta por hacer, con el botón para hacerlo. */
function Tasks({
  tasks,
  onAnswer,
  onCollect,
}: {
  tasks: BusinessTasks;
  onAnswer: (booking: BookingView) => void;
  onCollect: (booking: BookingView) => void;
}) {
  const { pending, error, submit } = useSubmit();
  if (tasks.confirm.length + tasks.collect.length + tasks.refund.length === 0) return null;

  const row = 'flex items-center justify-between gap-3 py-2 xl:flex-col xl:items-stretch xl:py-3';
  return (
    <section className="rounded-tarjeta bg-notice px-4.5 py-3.5 text-notice-foreground">
      <h2 className="titulo-3">Te falta</h2>
      {tasks.confirm.map((booking) => (
        <div key={booking.id} className={row}>
          <p className="min-w-0">
            <strong className="text-foreground">
              ¿Te llegaron {formatCents(booking.depositCents)} de {booking.customer.fullName}?
            </strong>
            <br />
            <span className="text-[15px]">
              {bookedName(booking)}, {formatRelativeDay(dayKey(booking.startTime)).toLowerCase()},{' '}
              {formatTime(booking.startTime)}
            </span>
          </p>
          <Action className="shrink-0 px-4" onClick={() => onAnswer(booking)}>
            Responder
          </Action>
        </div>
      ))}
      {tasks.collect.map((booking) => (
        <div key={booking.id} className={row}>
          <p className="min-w-0">
            <strong className="text-foreground">{booking.customer?.fullName}</strong>
            <br />
            <span className="text-[15px]">
              {bookedName(booking)}, {formatRelativeDay(dayKey(booking.startTime)).toLowerCase()},{' '}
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
            <strong className="text-foreground">Devolver {formatCents(booking.refundCents)}</strong>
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
        <p role="alert" className="font-semibold text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

const PX_PER_MINUTE = 1.2;

function Board({
  board,
  bookings,
  today,
  now,
  onOpen,
}: {
  board: DayBoard;
  bookings: BookingView[];
  today: string;
  now: string;
  onOpen: (sheet: OpenSheet) => void;
}) {
  if (board.services.length === 0) {
    return (
      <p className="rounded-xl bg-muted p-6">
        No tienes canchas todavía. Agrega la primera en “Mi negocio”.
      </p>
    );
  }
  return (
    <DayGrid
      day={board.day}
      today={today}
      now={now}
      pxPerMinute={PX_PER_MINUTE}
      columns={board.services.map(({ service, turns }) => ({
        key: service.id,
        name: service.name,
        note: courtKind(service.kind).label,
        onOpen: () => onOpen({ type: 'close', service }),
        cells: [
          ...turns.map((turn) => ({
            key: turn.startTime,
            startTime: turn.startTime,
            endTime: turn.endTime,
            render: (style: CellStyle) => (
              <TurnCell
                key={turn.startTime}
                service={service}
                turn={turn}
                style={style}
                onOpen={() => onOpen({ type: 'turn', service, turn })}
              />
            ),
          })),
          ...bookings
            .filter((booking) => booking.serviceId === service.id)
            .map((booking) => ({
              key: booking.id,
              startTime: booking.startTime,
              endTime: booking.endTime,
              render: (style: CellStyle) => (
                <BookingCell
                  key={booking.id}
                  booking={booking}
                  column={service.name}
                  style={style}
                  onOpen={() => onOpen({ type: 'booking', booking })}
                />
              ),
            })),
        ],
      }))}
    />
  );
}

function TurnCell({
  service,
  turn,
  style,
  onOpen,
}: {
  service: Service;
  turn: BoardTurn;
  style: CellStyle;
  onOpen: () => void;
}) {
  const label = { free: 'Libre', closed: 'Cerrado', past: 'Sin reserva' }[turn.status];
  if (turn.status === 'past') {
    return (
      <div style={style} className={cn(CELL, 'cursor-default bg-muted text-muted-foreground')}>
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
          ? 'bg-cupo-soft text-foreground transition-colors hover:bg-cupo-soft-hover'
          : 'rayado text-foreground',
      )}
    >
      {style.height > ONE_LINE_PX && (
        <span className="flex items-center justify-between font-semibold">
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
        Todavía no tienes reservas. Si alguien te llama, toca un espacio libre en la agenda y
        apártalo a su nombre.
      </p>
    );
  }
  return [...groupBy(bookings, (booking) => booking.day)].map(([day, list]) => (
    <section key={day}>
      <h2 className="border-b border-foreground pb-2 titulo-2">{formatRelativeDay(day, today)}</h2>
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
                {bookedName(booking)}, {formatDuration(minutesBetween(booking))}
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
