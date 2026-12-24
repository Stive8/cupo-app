'use client';

import { useEffect, useState } from 'react';
import {
  answerPayment,
  cancelBooking,
  cancelFollowing,
  collectPayment,
  listBookingEvents,
  listMoveOptions,
  moveBooking,
  repeatBooking,
  setNoShow,
  undoCollect,
} from '@/app/panel/actions';
import { Action, actionClass, Chip, Detail, ErrorText, Note, Option } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { useChannels } from '@/components/channels-provider';
import { approvedText, bookedName, reminderText, whatsappUrl } from '@/lib/booking-text';
import { noticeOf } from '@/lib/channels';
import {
  dayKey,
  formatCents,
  formatDay,
  formatPhone,
  formatTime,
  formatTimeRange,
  formatWeekday,
  minuteOf,
  plural,
} from '@/lib/format';
import { groupBy } from '@/lib/utils';
import { SOURCES } from '@/lib/booking-history';
import type { BookingEvent, BookingView, MoveOption, RepeatResult } from '@/lib/types/api';
import { bookingLook, describeBooking } from './booking-look';
import { EventList } from './event-list';
import { PremiumTag, PremiumTeaser, usePremium } from './premium';
import { notify, useSubmit } from './use-submit';
import { WeekStrip } from '@/components/week-strip';

export type BookingMode = 'detail' | 'collect' | 'move' | 'repeat' | 'cancel' | 'approved';

interface BookingSheetProps {
  booking: BookingView;
  now: string;
  mode?: BookingMode;
  onClose: () => void;
  onMoved?: (day: string) => void;
}

/** Por dónde le avisa Reservanza a quien reservó; null si lo tiene que avisar el negocio. */
const useNotice = (booking: BookingView) => noticeOf(useChannels(), booking);

const noticeText = (notice: string | null) =>
  notice ? `Le avisaremos ${notice}.` : 'Avísale tú: no le llega ningún mensaje.';

const nameOf = (booking: BookingView) => booking.customer.fullName ?? 'Cliente';

/** Todo lo que se puede hacer con una reserva. */
export function BookingSheet({ mode: initial = 'detail', ...props }: BookingSheetProps) {
  const [mode, setMode] = useState<BookingMode>(initial);
  if (mode === 'collect') return <CollectSheet {...props} />;
  if (mode === 'move') return <MoveSheet {...props} />;
  if (mode === 'repeat') return <RepeatSheet {...props} />;
  if (mode === 'approved') return <ApprovedSheet {...props} />;
  return <DetailSheet {...props} mode={mode} onMode={setMode} />;
}

function DetailSheet({
  booking,
  now,
  mode,
  onMode,
  onClose,
}: BookingSheetProps & { mode: BookingMode; onMode: (mode: BookingMode) => void }) {
  const { pending, error, submit } = useSubmit();
  const { isPremium, isOwner } = usePremium();
  const notice = useNotice(booking);
  const name = nameOf(booking);
  const { phone, email } = booking.customer;
  const { whatsapp } = useChannels();
  const started = booking.startTime <= now;
  const owes = booking.status !== 'pending' && booking.balanceCents > 0;
  const canMove = !started && booking.status === 'confirmed';
  // Con WhatsApp conectado, los recordatorios salen solos.
  const canRemind = canMove && phone && !whatsapp;
  // Quien no es dueño no puede activar Premium: no se le ofrece.
  const canRepeat =
    ['confirmed', 'completed'].includes(booking.status) &&
    !booking.noShow &&
    (isPremium || isOwner);
  // Lo que se apartó a mano también se puede soltar después, por si fue un error.
  const canCancel =
    ['pending', 'confirmed'].includes(booking.status) &&
    !booking.noShow &&
    !booking.awaitsAnswer &&
    (!started || booking.byBusiness);

  return (
    <Sheet
      title={name}
      description={`${bookedName(booking)}, ${formatDay(dayKey(booking.startTime)).toLowerCase()}, ${formatTimeRange(booking)}`}
      onClose={onClose}
    >
      <p className={`rounded-boton px-3.5 py-3 font-semibold ${bookingLook(booking).soft}`}>
        {describeBooking(booking)}
      </p>
      <div className="flex flex-col gap-1.5">
        <Detail label="Celular">{phone ? formatPhone(phone) : 'Sin registrar'}</Detail>
        {email && <Detail label="Correo"><span className="break-all">{email}</span></Detail>}
        <Detail label="Precio">{formatCents(booking.totalCents)}</Detail>
        {booking.source && <Detail label="Llegó">{SOURCES[booking.source]}</Detail>}
        {booking.seriesId && <Detail label="Hora fija">Cada semana</Detail>}
        {booking.notes && <Detail label="Nota">{booking.notes}</Detail>}
      </div>
      <ErrorText>{error}</ErrorText>
      {mode === 'cancel' ? (
        <div className="flex flex-col gap-3">
          <p className="font-semibold">
            {booking.paidCents > 0
              ? `Tendrás que devolverle ${formatCents(booking.paidCents)} a ${name}.`
              : 'La hora quedará libre para otros clientes.'}{' '}
            {noticeText(notice)}{' '}
            No se puede deshacer.
          </p>
          {booking.seriesId && (
            <p>
              Es una hora fija. Si cancelas también las que siguen y alguna ya está pagada, la
              devolución queda en “Te falta”.
            </p>
          )}
          <Action
            variant="danger"
            disabled={pending}
            onClick={() =>
              submit(
                () => cancelBooking(booking.id),
                () => {
                  onClose();
                  notify('Reserva cancelada');
                },
              )
            }
          >
            {booking.seriesId ? 'Cancelar solo esta' : 'Cancelar reserva'}
          </Action>
          {booking.seriesId && (
            <Action
              variant="danger"
              disabled={pending}
              onClick={() =>
                submit(
                  () => cancelFollowing(booking.id),
                  ({ cancelled }) => {
                    onClose();
                    notify(`${plural(cancelled, 'reserva cancelada', 'reservas canceladas')}`);
                  },
                )
              }
            >
              Cancelar esta y las semanas que siguen
            </Action>
          )}
          <Action variant="secondary" disabled={pending} onClick={() => onMode('detail')}>
            Conservar reserva
          </Action>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {booking.awaitsAnswer && (
            <AnswerPayment
              booking={booking}
              onClose={onClose}
              onApproved={() => onMode('approved')}
            />
          )}
          {owes && (
            <Action onClick={() => onMode('collect')}>
              Cobrar {formatCents(booking.balanceCents)}
            </Action>
          )}
          {canRemind && (
            <a
              href={whatsappUrl(phone, reminderText(booking))}
              target="_blank"
              rel="noreferrer"
              className={actionClass('secondary')}
            >
              Recordarle por WhatsApp
            </a>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3">
            {phone && (
              <a
                href={whatsappUrl(phone)}
                target="_blank"
                rel="noreferrer"
                className={actionClass('secondary')}
              >
                {canRemind ? 'Escribirle' : 'WhatsApp'}
              </a>
            )}
            {canMove && (
              <Action variant="secondary" onClick={() => onMode('move')}>
                Cambiar hora
              </Action>
            )}
            {started && owes && (
              <Action
                variant="secondary"
                disabled={pending}
                onClick={() =>
                  submit(
                    () => setNoShow(booking.id, true),
                    () => {
                      onClose();
                      notify('Anotado: no llegó', () => setNoShow(booking.id, false));
                    },
                  )
                }
              >
                No llegó
              </Action>
            )}
          </div>
          {canMove && booking.staffMemberId && (
            <OtherStaff booking={booking} now={now} onClose={onClose} />
          )}
          {canRepeat && (
            <Action variant="link" className="gap-2" onClick={() => onMode('repeat')}>
              {booking.seriesId ? 'Alargar la hora fija' : 'Repetir cada semana'}
              <PremiumTag />
            </Action>
          )}
          <History bookingId={booking.id} />
          {canCancel && (
            <Action variant="link" className="text-destructive" onClick={() => onMode('cancel')}>
              Cancelar reserva
            </Action>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Quedó en firme. Si Reservanza no le escribe, el negocio le avisa con un toque. */
function ApprovedSheet({ booking, onClose }: BookingSheetProps) {
  return (
    <Sheet
      title="Reserva aprobada"
      description={`Avísale a ${nameOf(booking)}: todavía no le llega ningún mensaje.`}
      onClose={onClose}
    >
      <a
        href={whatsappUrl(booking.customer.phone!, approvedText(booking))}
        target="_blank"
        rel="noreferrer"
        className={actionClass('primary')}
        onClick={onClose}
      >
        Avisarle por WhatsApp
      </a>
      <Action variant="secondary" onClick={onClose}>
        Ahora no
      </Action>
    </Sheet>
  );
}

/** Si llegó, la reserva queda en firme; si no, se cancela y la hora queda libre. */
function AnswerPayment({
  booking,
  onClose,
  onApproved,
}: Pick<BookingSheetProps, 'booking' | 'onClose'> & { onApproved: () => void }) {
  const { pending, error, submit } = useSubmit();
  const notice = useNotice(booking);
  const [denying, setDenying] = useState(false);
  const isLost = booking.status === 'cancelled';

  const answer = (received: boolean) =>
    submit(
      () => answerPayment(booking.id, received),
      () => {
        if (received && !isLost && !notice && booking.customer.phone) return onApproved();
        onClose();
        if (isLost) notify(received ? 'Anotado. Mira en “Te falta” si debes devolverlo' : 'Anotado');
        else notify(received ? `Reserva confirmada${notice ? `. Le avisamos ${notice}` : ''}` : 'Reserva cancelada. La hora quedó libre');
      },
    );

  return (
    <div className="flex flex-col gap-3 border-b pb-4">
      {denying ? (
        <>
          <p className="font-semibold">
            {isLost ? 'La reserva sigue cancelada.' : 'La reserva se cancela y la hora queda libre.'}{' '}
            Antes pregúntale a {nameOf(booking)}: el
            pago puede estar a nombre de otra persona.{' '}
            {noticeText(notice)}{' '}
            No se puede deshacer.
          </p>
          <Action variant="danger" disabled={pending} onClick={() => answer(false)}>
            {isLost ? 'No me llegó' : 'No me llegó, cancelar'}
          </Action>
          <Action variant="secondary" disabled={pending} onClick={() => setDenying(false)}>
            Volver
          </Action>
        </>
      ) : (
        <>
          <Action disabled={pending} onClick={() => answer(true)}>
            Sí me llegó
          </Action>
          <Action variant="secondary" disabled={pending} onClick={() => setDenying(true)}>
            No me llegó
          </Action>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** Quién hizo qué con la reserva, para aclarar un reclamo. */
function History({ bookingId }: { bookingId: string }) {
  const { pending, error, submit } = useSubmit();
  const [events, setEvents] = useState<BookingEvent[] | null>(null);

  if (events) {
    return (
      <section className="border-t pt-3">
        <h3 className="font-semibold">Historial</h3>
        <EventList events={events} />
      </section>
    );
  }
  return (
    <>
      <Action
        variant="link"
        disabled={pending}
        onClick={() => submit(() => listBookingEvents(bookingId), setEvents)}
      >
        {pending ? 'Buscando…' : 'Ver historial'}
      </Action>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

function CollectSheet({ booking, onClose }: BookingSheetProps) {
  const { pending, error, submit } = useSubmit();
  const amount = formatCents(booking.balanceCents);

  const collect = (provider: 'cash' | 'transfer') =>
    submit(
      () => collectPayment(booking.id, provider),
      (payment) => {
        onClose();
        notify(`Cobraste ${amount}`, () => undoCollect(payment.id));
      },
    );

  return (
    <Sheet
      title={`Cobrar ${amount}`}
      description={`${nameOf(booking)}, ${bookedName(booking)}, ${formatTime(booking.startTime)}`}
      onClose={onClose}
    >
      <p className="font-semibold">¿Cómo te pagó?</p>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col gap-3">
        <Option disabled={pending} onClick={() => collect('cash')}>
          <span className="block text-lg font-bold">Efectivo</span>
        </Option>
        <Option disabled={pending} onClick={() => collect('transfer')}>
          <span className="block text-lg font-bold">Transferencia</span>
          <span className="block text-muted-foreground">Nequi, Daviplata o banco</span>
        </Option>
      </div>
    </Sheet>
  );
}

const moveTo = ({ serviceId, staffMemberId, startTime }: MoveOption) => ({
  serviceId,
  staffMemberId: staffMemberId ?? undefined,
  startTime,
});

/** Pasa la cita a otra persona sin cambiar la hora, para cuando alguien no puede venir. */
function OtherStaff({ booking, onClose }: BookingSheetProps) {
  const { pending, error, submit } = useSubmit();
  const [options, setOptions] = useState<MoveOption[]>([]);
  const { id, startTime, staffMemberId, serviceName, staffName, day } = booking;

  useEffect(() => {
    let current = true;
    listMoveOptions(id, day)
      .catch(() => null)
      .then((result) => {
        // Si falla, la cita se puede pasar igual desde "Cambiar hora".
        if (!current || !result?.ok) return;
        setOptions(
          result.data.filter(
            (option) => option.startTime === startTime && option.staffMemberId !== staffMemberId,
          ),
        );
      });
    return () => {
      current = false;
    };
  }, [id, day, startTime, staffMemberId]);

  if (options.length === 0) return null;
  return (
    <div>
      <p className="mb-1.5 font-semibold">Pasar a otro barbero a la misma hora</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip
            key={option.staffMemberId}
            disabled={pending}
            onClick={() =>
              submit(
                () => moveBooking(id, moveTo(option)),
                () => {
                  onClose();
                  notify(`${serviceName} ahora es con ${option.staffName}, no con ${staffName}`);
                },
              )
            }
          >
            {option.staffName}
          </Chip>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

const WEEKS = [4, 8, 12];

/** Hora fija: aparta lo mismo cada semana, de una sola vez. */
function RepeatSheet({ booking, onClose }: BookingSheetProps) {
  const { pending, error, submit } = useSubmit();
  const { isPremium } = usePremium();
  const [weeks, setWeeks] = useState(WEEKS[0]);
  const [result, setResult] = useState<RepeatResult | null>(null);
  const when = `${formatWeekday(booking.startTime)} a las ${formatTime(booking.startTime)}`;

  if (result) {
    return (
      <Sheet title="Hora fija apartada" description={`${nameOf(booking)}, ${when}`} onClose={onClose}>
        <p>
          {result.booked.length === 1 ? 'Quedó' : 'Quedaron'}{' '}
          <strong>{plural(result.booked.length, 'semana apartada', 'semanas apartadas')}</strong>,
          hasta el {formatDay(dayKey(result.booked.at(-1)!)).toLowerCase()}.
        </p>
        {result.skipped.length > 0 && (
          <Note>
            No se pudo en {result.skipped.length === 1 ? 'esta fecha' : 'estas fechas'}, porque la
            hora está ocupada o no abres:{' '}
            {result.skipped.map((at) => formatDay(dayKey(at)).toLowerCase()).join(', ')}.
          </Note>
        )}
        <Action onClick={onClose}>Listo</Action>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="Repetir cada semana"
      description={`${nameOf(booking)}, ${bookedName(booking)}, ${when}`}
      onClose={onClose}
    >
      {isPremium ? (
        <>
          <div role="group" aria-label="¿Cuántas semanas?">
            <p className="mb-1.5 font-semibold">
              {booking.seriesId ? '¿Hasta cuántas semanas después de esta?' : '¿Cuántas semanas más?'}
            </p>
            <div className="flex flex-wrap gap-2">
              {WEEKS.map((count) => (
                <Chip key={count} selected={count === weeks} onClick={() => setWeeks(count)}>
                  {count} semanas
                </Chip>
              ))}
            </div>
          </div>
          <p className="text-muted-foreground">
            Cada semana queda como una reserva aparte, con el precio de ese día y sin anticipo.
            Puedes cobrar, mover o cancelar una sin tocar las demás.
            {booking.seriesId && ' Las que ya están apartadas no se repiten.'}
          </p>
          <ErrorText>{error}</ErrorText>
          <Action
            disabled={pending}
            onClick={() => submit(() => repeatBooking(booking.id, weeks), setResult)}
          >
            {pending ? 'Apartando…' : `${booking.seriesId ? 'Completar' : 'Apartar'} ${weeks} semanas`}
          </Action>
        </>
      ) : (
        <PremiumTeaser>
          Aparta la misma hora por 4, 8 o 12 semanas de una sola vez, para el grupo o el cliente que
          siempre viene.
        </PremiumTeaser>
      )}
    </Sheet>
  );
}

const NEAREST = 6;

function MoveSheet({ booking, onClose, onMoved }: BookingSheetProps) {
  const { pending, error, setError, submit } = useSubmit();
  const notice = useNotice(booking);
  const today = booking.businessToday;
  const [day, setDay] = useState(booking.day);
  const [loaded, setLoaded] = useState<{ day: string; options: MoveOption[]; error?: string }>();
  const [choice, setChoice] = useState<MoveOption | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let current = true;
    listMoveOptions(booking.id, day)
      .catch(() => ({ ok: false as const, error: 'No pudimos cargar las horas. Prueba de nuevo.' }))
      .then((result) => {
        if (!current) return;
        setLoaded(
          result.ok ? { day, options: result.data } : { day, options: [], error: result.error },
        );
      });
    return () => {
      current = false;
    };
  }, [booking.id, day]);

  const options = loaded?.day === day ? loaded.options : null;
  // Una lista por cancha o, en una barbería, por persona.
  const placeOf = (option: MoveOption) => option.staffMemberId ?? option.serviceId;
  const places = [...groupBy(options ?? [], placeOf).values()];
  // Lo más cercano a la hora que ya tenía, aunque sea otro día.
  const distance = (option: MoveOption) =>
    Math.abs(minuteOf(option.startTime, day) - minuteOf(booking.startTime, booking.day));
  const nearest = (list: MoveOption[]) =>
    showAll
      ? list
      : [...list]
          .sort((a, b) => distance(a) - distance(b))
          .slice(0, NEAREST)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));

  function save() {
    if (!choice) return setError('Elige la nueva hora.');
    submit(
      () => moveBooking(booking.id, moveTo(choice)),
      () => {
        onClose();
        onMoved?.(day);
        notify(
          notice
            ? `Hora cambiada. Le avisamos ${notice}`
            : 'Hora cambiada. Avísale al cliente',
        );
      },
    );
  }

  return (
    <Sheet
      title="Cambiar hora"
      description={`${nameOf(booking)}. Ahora tiene ${bookedName(booking)}, ${formatDay(dayKey(booking.startTime)).toLowerCase()}, ${formatTimeRange(booking)}`}
      onClose={onClose}
    >
      <WeekStrip
        day={day}
        today={today}
        onlyFuture
        onChange={(next) => {
          setDay(next);
          setChoice(null);
          setError('');
        }}
      />
      {!options && <p className="text-muted-foreground">Buscando horas libres…</p>}
      {loaded?.day === day && <ErrorText>{loaded.error}</ErrorText>}
      {options?.length === 0 && !loaded?.error && (
        <p>No hay espacio libre este día. Prueba con otro.</p>
      )}
      {places.map((list) => (
        <div key={placeOf(list[0])}>
          <p className="mb-1.5 font-semibold">{list[0].staffName ?? list[0].serviceName}</p>
          <div className="flex flex-wrap gap-2">
            {nearest(list).map((option) => (
              <Chip
                key={option.startTime}
                selected={option === choice}
                onClick={() => {
                  setChoice(option);
                  setError('');
                }}
              >
                {formatTime(option.startTime)}
              </Chip>
            ))}
          </div>
        </div>
      ))}
      {!showAll && places.some((list) => list.length > NEAREST) && (
        <Action variant="link" className="self-start" onClick={() => setShowAll(true)}>
          Ver todas las horas
        </Action>
      )}
      {choice && choice.totalCents !== booking.totalCents && (
        <Note>
          El precio pasa de {formatCents(booking.totalCents)} a {formatCents(choice.totalCents)}.{' '}
          {choice.totalCents < booking.paidCents
            ? `Ya pagó ${formatCents(booking.paidCents)}: tendrás que devolverle ${formatCents(booking.paidCents - choice.totalCents)}.`
            : 'La diferencia se arregla al llegar.'}
        </Note>
      )}
      <ErrorText>{error}</ErrorText>
      <Action disabled={pending} onClick={save}>
        {pending ? 'Cambiando…' : 'Cambiar hora'}
      </Action>
    </Sheet>
  );
}
