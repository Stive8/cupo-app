'use client';

import { useState, type FormEvent } from 'react';
import {
  bookTurn,
  cancelBooking,
  closeTurns,
  openTurns,
  type TurnRange,
} from '@/app/panel/actions';
import { Action, Chip, ErrorText, SelectField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import {
  addDays,
  dayKey,
  formatCents,
  formatDay,
  formatMinute,
  formatTime,
  formatTimeRange,
  minuteOf,
  minutesBetween,
  startOfDay,
} from '@/lib/format';
import { doesService } from '@/lib/verticals';
import type { CustomerSummary, DayBoard, Service, StaffDay, StaffRange } from '@/lib/types/api';
import { CustomerFields, customerProblem } from './customer-fields';
import { notify, useSubmit } from './use-submit';

const MINUTE_MS = 60_000;
const STEP_MINUTES = 15;

const later = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * MINUTE_MS).toISOString();

/** Horas a las que cabe algo de esa duración: cada cuarto de hora y apenas empieza el rato. */
function startsIn({ startTime, endTime }: StaffRange, duration: number): string[] {
  const day = dayKey(startTime);
  const first = minuteOf(startTime, day);
  const last = first + minutesBetween({ startTime, endTime }) - duration;
  const starts = last >= first ? [first] : [];
  const aligned = Math.floor(first / STEP_MINUTES + 1) * STEP_MINUTES;
  for (let minute = aligned; minute <= last; minute += STEP_MINUTES) starts.push(minute);
  return starts.map((minute) => later(startOfDay(day), minute));
}

/** Aparta un espacio libre para quien llamó o llegó sin cita. */
export function BookAppointmentSheet({
  businessId,
  member,
  range,
  tapped,
  services,
  customers,
  onClose,
}: {
  businessId: string;
  member: StaffDay;
  /** El espacio libre. */
  range: StaffRange;
  /** La hora que se tocó dentro del espacio. */
  tapped: string;
  services: Service[];
  customers: CustomerSummary[];
  onClose: () => void;
}) {
  const { pending, error, setError, submit } = useSubmit();
  const able = services.filter(({ id }) => doesService(member, id));
  const [serviceId, setServiceId] = useState(able[0]?.id);
  const [wanted, setWanted] = useState(tapped);
  const [customer, setCustomer] = useState({ name: '', phone: '' });

  const service = able.find(({ id }) => id === serviceId) ?? able[0];
  const starts = service ? startsIn(range, service.durationMinutes) : [];
  // Si a esa hora no alcanza, la última en la que sí.
  const startTime = starts.findLast((start) => start <= wanted) ?? starts[0];
  const chosen = startTime &&
    service && { startTime, endTime: later(startTime, service.durationMinutes) };

  function book(event: FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    const problem = customerProblem(customer);
    if (problem) return setError(problem);
    submit(
      () =>
        bookTurn(businessId, {
          serviceId: service.id,
          staffMemberId: member.id,
          startTime: chosen.startTime,
          customerName: customer.name,
          customerPhone: customer.phone || undefined,
        }),
      (booking) => {
        onClose();
        notify('Cita apartada', () => cancelBooking(booking.id));
      },
    );
  }

  function close() {
    const closing = {
      staffMemberId: member.id,
      startTime: range.startTime,
      endTime: range.endTime,
    };
    submit(
      () => closeTurns(businessId, closing),
      () => {
        onClose();
        notify('Espacio cerrado', () => openTurns(businessId, [closing]));
      },
    );
  }

  return (
    <Sheet
      title={`Apartar con ${member.name}`}
      description={`${formatDay(dayKey(range.startTime))}, libre de ${formatTimeRange(range)}`}
      onClose={onClose}
    >
      <form onSubmit={book} className="flex flex-col gap-4.5">
        {able.length === 0 && <p>{member.name} no tiene servicios. Elígelos en “Mi negocio”.</p>}
        {service && (
          <>
            <div role="group" aria-label="¿Qué se va a hacer?">
              <p className="mb-1.5 font-semibold">¿Qué se va a hacer?</p>
              <div className="flex flex-wrap gap-2">
                {able.map(({ id, name }) => (
                  <Chip
                    key={id}
                    selected={id === service.id}
                    onClick={() => {
                      setServiceId(id);
                      setError('');
                    }}
                  >
                    {name}
                  </Chip>
                ))}
              </div>
            </div>
            {chosen ? (
              <SelectField
                label="¿A qué hora empieza?"
                value={chosen.startTime}
                onChange={({ target }) => setWanted(target.value)}
              >
                {starts.map((start) => (
                  <option key={start} value={start}>
                    {formatTime(start)}
                  </option>
                ))}
              </SelectField>
            ) : (
              <ErrorText>Ese servicio no cabe en este espacio.</ErrorText>
            )}
            <CustomerFields
              value={customer}
              customers={customers}
              onChange={(value) => {
                setCustomer(value);
                setError('');
              }}
            />
          </>
        )}
        <ErrorText>{error}</ErrorText>
        {chosen && (
          <Action type="submit" disabled={pending}>
            {pending
              ? 'Guardando…'
              : `Apartar de ${formatTimeRange(chosen)} por ${formatCents(service.priceCents)}`}
          </Action>
        )}
        <Action variant="link" disabled={pending} onClick={close}>
          Cerrar este espacio
        </Action>
      </form>
    </Sheet>
  );
}

const HALF_HOUR = 30;

/** Cierra un rato o el día, de una persona o de todas. */
export function CloseStaffSheet({
  businessId,
  board,
  member,
  onEdit,
  onClose,
}: {
  businessId: string;
  board: DayBoard;
  /** Null: todos. */
  member: StaffDay | null;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const { pending, error, setError, submit } = useSubmit();
  const people = member ? [member] : board.staff.filter(({ isGone }) => !isGone);
  const withStatus = (status: StaffRange['status']) =>
    people.flatMap(({ id, ranges }) =>
      ranges
        .filter((range) => range.status === status)
        .map(({ startTime, endTime }) => ({ staffMemberId: id, startTime, endTime })),
    );
  const free = withStatus('free');
  const closed = withStatus('closed');

  const opens = Math.min(...people.flatMap(({ hours }) => (hours ? [hours.open] : [])));
  const closes = Math.max(...people.flatMap(({ hours }) => (hours ? [hours.close] : [])));
  const firstFree = free.length
    ? Math.min(...free.map(({ startTime }) => minuteOf(startTime, board.day)))
    : opens;
  const [from, setFrom] = useState(firstFree);
  const [to, setTo] = useState(Math.min(closes, firstFree + 60));

  const at = (minute: number) => later(startOfDay(board.day), minute);
  const scope = member ? { staffMemberId: member.id } : {};
  const wholeDay: TurnRange = {
    ...scope,
    startTime: startOfDay(board.day),
    endTime: startOfDay(addDays(board.day, 1)),
  };

  /** Al deshacer se abre solo lo que estaba libre, no lo que ya estaba cerrado. */
  function close(range: TurnRange, done: string) {
    const undo = free
      .map((each) => ({
        ...each,
        startTime: each.startTime > range.startTime ? each.startTime : range.startTime,
        endTime: each.endTime < range.endTime ? each.endTime : range.endTime,
      }))
      .filter((each) => each.startTime < each.endTime);
    if (undo.length === 0) return setError('Ese rato ya no tiene espacios libres.');
    submit(
      () => closeTurns(businessId, range),
      () => {
        onClose();
        notify(done, () => openTurns(businessId, undo));
      },
    );
  }

  const reopen = () =>
    submit(
      () => openTurns(businessId, [wholeDay]),
      () => {
        onClose();
        notify('Todo abierto otra vez');
      },
    );

  const options = (first: number, last: number, current: number) => {
    const minutes = new Set([current]);
    for (let minute = Math.ceil(first / HALF_HOUR) * HALF_HOUR; minute <= last; minute += HALF_HOUR)
      minutes.add(minute);
    return [...minutes]
      .sort((a, b) => a - b)
      .map((minute) => (
        <option key={minute} value={minute}>
          {formatMinute(minute)}
        </option>
      ));
  };

  return (
    <Sheet
      title={member?.name ?? 'Cerrar para todos'}
      description={formatDay(board.day)}
      onClose={onClose}
    >
      {free.length > 0 && (
        <>
          <p className="text-muted-foreground">
            Lo que cierres no toca las citas que ya {member ? 'tiene' : 'hay'}.
            {member && board.staff.length > 1 && ' Los demás siguen igual.'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Desde"
              value={from}
              onChange={({ target }) => {
                const next = Number(target.value);
                setFrom(next);
                if (to <= next) setTo(Math.min(closes, next + 60));
                setError('');
              }}
            >
              {options(firstFree, closes - HALF_HOUR, from)}
            </SelectField>
            <SelectField
              label="Hasta"
              value={to}
              onChange={({ target }) => {
                setTo(Number(target.value));
                setError('');
              }}
            >
              {options(from + 1, closes, to)}
            </SelectField>
          </div>
        </>
      )}
      {free.length + closed.length === 0 && (
        <p>
          {member && !member.hours
            ? `${member.name} no atiende este día.`
            : 'No quedan espacios libres para cerrar.'}
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      {free.length > 0 && (
        <>
          <Action
            disabled={pending}
            onClick={() =>
              close({ ...scope, startTime: at(from), endTime: at(to) }, 'Rato cerrado')
            }
          >
            Cerrar ese rato
          </Action>
          <Action
            variant="secondary"
            disabled={pending}
            onClick={() => close(wholeDay, 'Día cerrado')}
          >
            {member ? `${member.name} no viene este día` : 'No abrimos este día'}
          </Action>
        </>
      )}
      {closed.length > 0 && (
        <Action variant={free.length > 0 ? 'link' : 'primary'} disabled={pending} onClick={reopen}>
          Volver a abrir lo que está cerrado
        </Action>
      )}
      {onEdit && (
        <Action variant="link" onClick={onEdit}>
          Cambiar sus servicios o descansos
        </Action>
      )}
    </Sheet>
  );
}

/** Un rato cerrado de la agenda de una persona. */
export function ClosedRangeSheet({
  businessId,
  member,
  range: { startTime, endTime },
  onClose,
}: {
  businessId: string;
  member: StaffDay;
  range: StaffRange;
  onClose: () => void;
}) {
  const { pending, error, submit } = useSubmit();
  const range = { staffMemberId: member.id, startTime, endTime };
  return (
    <Sheet
      title="Rato cerrado"
      description={`${member.name}, ${formatDay(dayKey(startTime)).toLowerCase()}, ${formatTimeRange(range)}`}
      onClose={onClose}
    >
      <p>Los clientes no pueden reservar este rato.</p>
      <ErrorText>{error}</ErrorText>
      <Action
        disabled={pending}
        onClick={() =>
          submit(
            () => openTurns(businessId, [range]),
            () => {
              onClose();
              notify('Rato abierto', () => closeTurns(businessId, range));
            },
          )
        }
      >
        Volver a abrir
      </Action>
    </Sheet>
  );
}
