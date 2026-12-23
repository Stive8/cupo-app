'use client';

import { useState, type FormEvent } from 'react';
import { bookTurn, cancelBooking, closeTurns, openTurns } from '@/app/panel/actions';
import { Action, ErrorText, Option } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { courtKind } from '@/lib/courts';
import {
  addDays,
  dayKey,
  formatCents,
  formatDay,
  formatDuration,
  formatTimeRange,
  minutesBetween,
  plural,
  startOfDay,
} from '@/lib/format';
import { lengthsFrom } from '@/lib/turns';
import type { BoardTurn, CustomerSummary, DayBoard, Service } from '@/lib/types/api';
import { CustomerFields, customerProblem } from './customer-fields';
import { notify, useSubmit } from './use-submit';

interface TurnSheetProps {
  businessId: string;
  service: Service;
  turn: BoardTurn;
  onClose: () => void;
}

export function BookSheet({
  businessId,
  service,
  turn,
  turns,
  customers,
  onClose,
}: TurnSheetProps & { turns: BoardTurn[]; customers: CustomerSummary[] }) {
  const { pending, error, setError, submit } = useSubmit();
  const [count, setCount] = useState(1);
  const [customer, setCustomer] = useState({ name: '', phone: '' });

  const options = lengthsFrom(
    turn,
    turns.filter((other) => other.status === 'free'),
  );
  // Si mientras tanto se ocupó el turno siguiente, vuelve a lo que cabe.
  const chosen = options[Math.min(count, options.length) - 1];

  function book(event: FormEvent) {
    event.preventDefault();
    const problem = customerProblem(customer);
    if (problem) return setError(problem);
    submit(
      () =>
        bookTurn(businessId, {
          serviceId: service.id,
          startTime: turn.startTime,
          turns: chosen.turns,
          customerName: customer.name,
          customerPhone: customer.phone || undefined,
        }),
      (booking) => {
        onClose();
        notify('Turno apartado', () => cancelBooking(booking.id));
      },
    );
  }

  function close() {
    const range = { serviceId: service.id, startTime: turn.startTime, endTime: turn.endTime };
    submit(
      () => closeTurns(businessId, range),
      () => {
        onClose();
        notify('Turno cerrado', () => openTurns(businessId, [range]));
      },
    );
  }

  return (
    <Sheet
      title={`Apartar ${service.name}`}
      description={`${formatDay(dayKey(turn.startTime))}, ${formatTimeRange(chosen)}`}
      onClose={onClose}
    >
      <form onSubmit={book} className="flex flex-col gap-4.5">
        {options.length > 1 && (
          <div>
            <p className="mb-1.5 font-semibold">¿Cuánto tiempo?</p>
            <div className="grid grid-cols-3 gap-2">
              {options.map((option) => (
                <Option
                  key={option.turns}
                  selected={option === chosen}
                  onClick={() => setCount(option.turns)}
                  className="px-1.5 py-3 text-center"
                >
                  <span className="block leading-tight font-bold">
                    {formatDuration(minutesBetween(option))}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {formatCents(option.totalCents)}
                  </span>
                </Option>
              ))}
            </div>
          </div>
        )}
        <CustomerFields
          value={customer}
          customers={customers}
          onChange={(value) => {
            setCustomer(value);
            setError('');
          }}
        />
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Guardando…' : `Apartar por ${formatCents(chosen.totalCents)}`}
        </Action>
        <Action variant="link" disabled={pending} onClick={close}>
          Cerrar este turno
        </Action>
      </form>
    </Sheet>
  );
}

export function ClosedSheet({ businessId, service, turn, onClose }: TurnSheetProps) {
  const { pending, error, submit } = useSubmit();
  const range = { serviceId: service.id, startTime: turn.startTime, endTime: turn.endTime };
  return (
    <Sheet
      title="Turno cerrado"
      description={`${service.name}, ${formatDay(dayKey(turn.startTime)).toLowerCase()}, ${formatTimeRange(turn)}`}
      onClose={onClose}
    >
      <p>Los clientes no pueden reservar este turno.</p>
      <ErrorText>{error}</ErrorText>
      <Action
        disabled={pending}
        onClick={() =>
          submit(
            () => openTurns(businessId, [range]),
            () => {
              onClose();
              notify('Turno abierto', () => closeTurns(businessId, range));
            },
          )
        }
      >
        Volver a abrir
      </Action>
    </Sheet>
  );
}

/** Junta turnos seguidos en un solo rato. */
function mergeRanges(serviceId: string, turns: BoardTurn[]) {
  const ranges: { serviceId: string; startTime: string; endTime: string }[] = [];
  for (const { startTime, endTime } of turns) {
    const last = ranges.at(-1);
    if (last?.endTime === startTime) last.endTime = endTime;
    else ranges.push({ serviceId, startTime, endTime });
  }
  return ranges;
}

/** Cierra o vuelve a abrir lo que está libre en un día, en una cancha o en todas. */
export function CloseDaySheet({
  businessId,
  board,
  service,
  onEdit,
  onClose,
}: {
  businessId: string;
  board: DayBoard;
  service: Service | null;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const { pending, error, submit } = useSubmit();
  const courts = board.services.filter((each) => !service || each.service.id === service.id);
  const withStatus = (status: BoardTurn['status']) =>
    courts.flatMap(({ service: { id }, turns }) =>
      mergeRanges(
        id,
        turns.filter((turn) => turn.status === status),
      ),
    );
  const countOf = (status: BoardTurn['status']) =>
    courts.flatMap(({ turns }) => turns).filter((turn) => turn.status === status).length;

  const free = countOf('free');
  const closed = countOf('closed');
  const reopening = free === 0 && closed > 0;
  const wholeDay = {
    serviceId: service?.id,
    startTime: startOfDay(board.day),
    endTime: startOfDay(addDays(board.day, 1)),
  };
  const day = formatDay(board.day);

  function change() {
    if (reopening) {
      return submit(
        () => openTurns(businessId, [wholeDay]),
        () => {
          onClose();
          notify('Turnos abiertos');
        },
      );
    }
    // Al deshacer solo se abre lo que estaba libre, no lo que ya estaba cerrado.
    const wereFree = withStatus('free');
    submit(
      () => closeTurns(businessId, wholeDay),
      () => {
        onClose();
        notify('Turnos cerrados', () => openTurns(businessId, wereFree));
      },
    );
  }

  return (
    <Sheet
      title={service ? service.name : day}
      description={service ? `${courtKind(service.kind).label}. ${day}` : 'Todas las canchas'}
      onClose={onClose}
    >
      <p>
        {reopening
          ? `${plural(closed, 'turno está cerrado', 'turnos están cerrados')}. Si los abres, los clientes podrán reservarlos.`
          : free
            ? `${free === 1 ? 'Se cierra el turno libre' : `Se cierran los ${free} turnos libres`} de ${service ? service.name : 'todas las canchas'} este día. Las reservas que ya tienes siguen en pie.`
            : 'No quedan turnos libres para cerrar.'}
      </p>
      <ErrorText>{error}</ErrorText>
      {(reopening || free > 0) && (
        <Action disabled={pending} onClick={change}>
          {reopening ? 'Volver a abrir' : 'Cerrar turnos libres'}
        </Action>
      )}
      {onEdit && (
        <Action variant="link" onClick={onEdit}>
          Editar cancha
        </Action>
      )}
    </Sheet>
  );
}
