import Link from 'next/link';
import { CheckIcon } from 'lucide-react';
import { actionClass, Note } from '@/components/kit';
import {
  bookingTitle,
  cancelledNote,
  contactUrl,
  hasAppDeposit,
  mapUrl,
  placeOf,
  receiptUrl,
  shareText,
  whatOf,
  withoutRehearsal,
  lateNightNote,
} from '@/lib/booking-text';
import { noticeOf } from '@/lib/channels';
import {
  dayKey,
  formatCents,
  formatMoment,
  formatPhone,
  formatRelativeDay,
  formatTime,
  formatShortRange,
  minuteOf,
} from '@/lib/format';
import { getBookingByLink } from '@/lib/server/bookings';
import { getChannels } from '@/lib/server/channels';
import { IS_TRIAL } from '@/lib/server/site';
import type { OwnBooking } from '@/lib/types/api';
import { cn } from '@/lib/utils';
import { CancelBooking } from './cancel-booking';
import { CorrectContact } from './correct-contact';
import { KeepFresh } from './keep-fresh';
import { SendReceipt } from './send-receipt';
import { ShareBooking } from './share-booking';

export default async function BookingPage({ params }: { params: Promise<{ link: string }> }) {
  const booking = await getBookingByLink((await params).link);
  const { status, link, isDirect } = booking;
  const isReady = status === 'confirmed';
  const inReview = status === 'pending' && isDirect;
  // Con un pago directo de por medio, lo que falte se arregla con el negocio.
  const isDisputed =
    status === 'cancelled' && isDirect && booking.cancellationReason === 'payment_rejected';

  const lateNight = lateNightNote(booking.day, booking.startTime);

  return (
    <>
      <section className={isReady ? 'bg-primary text-white' : 'bg-muted'}>
        <div className="mx-auto max-w-2xl px-5 pt-6 pb-8">
          <h1
            className={
              isReady ? 'flex items-center gap-2 text-lg font-semibold text-cupo' : 'titulo-1'
            }
          >
            {isReady && <CheckIcon className="size-5.5" strokeWidth={3} aria-hidden="true" />}
            {bookingTitle(booking)}
          </h1>
          <p className={cn('mt-4 text-lg', isReady && 'text-on-primary-muted')}>
            {formatRelativeDay(dayKey(booking.startTime))}
          </p>
          <p
            className={cn(
              'titulo',
              isReady
                ? 'text-[clamp(36px,11.5vw,56px)] leading-[1.08] tracking-[-0.045em]'
                : 'text-[28px] leading-tight',
            )}
          >
            {formatShortRange(booking)}
          </p>
          {lateNight && <p className="mt-1 font-semibold">{lateNight}</p>}
          {isReady && <PlaceInDay booking={booking} />}
          <p className="titulo mt-5 text-xl leading-tight tracking-[-0.02em]">
            {booking.businessName}
          </p>
          <p className={cn('mt-1', isReady ? 'text-on-primary-muted' : 'text-muted-foreground')}>
            {whatOf(booking)}. {placeOf(booking)}
          </p>
        </div>
      </section>
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-5 pt-6 pb-10">
        {inReview && <InReview booking={booking} />}
        {status === 'pending' && !inReview && <Unpaid booking={booking} />}
        {isReady && <Ready booking={booking} />}
        {status === 'completed' && booking.paidCents > 0 && (
          <p>Pagaste {formatCents(booking.paidCents)}.</p>
        )}
        {status === 'cancelled' && (
          <p>{cancelledNote(IS_TRIAL ? withoutRehearsal(booking) : booking)}</p>
        )}
        {IS_TRIAL && hasAppDeposit(booking) && (
          <Note>
            {status === 'cancelled'
              ? 'El anticipo fue un ensayo: no se te cobró, así que no hay nada que devolverte.'
              : 'El anticipo fue un ensayo: no se te cobró.'}
          </Note>
        )}
        {status === 'cancelled' && booking.awaitsAnswer && booking.businessPhone && (
          <a
            href={receiptUrl(booking)!}
            target="_blank"
            rel="noreferrer"
            className={actionClass('secondary')}
          >
            Enviar el comprobante por WhatsApp
          </a>
        )}
        {(isReady || isDisputed || status === 'completed' || booking.refundCents > 0) && (
          <Contact booking={booking} />
        )}
        {(status === 'completed' || status === 'cancelled') && (
          <Link href={`/negocios/${booking.businessId}`} className={actionClass('primary')}>
            Reservar otra vez
          </Link>
        )}

        {(booking.canChange || booking.canCancel) && (
          <div className="border-t pt-3">
            {isReady && !booking.canChange && (
              <p className="mb-1 text-[15px] text-muted-foreground">
                Falta menos de un día: para cambiar la hora,{' '}
                {booking.businessPhone ? 'escríbele al negocio' : 'habla con el negocio'}.
              </p>
            )}
            <div className="flex flex-wrap gap-x-5">
              {booking.canChange && (
                <Link href={`/r/${link}/cambiar`} className={actionClass('link')}>
                  Cambiar la hora
                </Link>
              )}
              {booking.canCancel && (
                <CancelBooking
                  link={link}
                  isPaid={booking.paidCents > 0}
                  mayHavePaid={inReview}
                  keptCents={booking.cancelKeptCents}
                  refundCents={booking.cancelRefundCents}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** Dónde cae la reserva en el día: el bloque ámbar es la hora que ya es suya. */
function PlaceInDay({ booking: { startTime, endTime } }: { booking: OwnBooking }) {
  const day = dayKey(startTime);
  const [start, end] = [minuteOf(startTime, day) / 60, minuteOf(endTime, day) / 60];
  const from = Math.min(6, Math.floor(start));
  const to = Math.max(24, Math.ceil(end));
  const percent = (hours: number) => `${(hours / (to - from)) * 100}%`;
  return (
    <div aria-hidden="true" className="relative mt-5 flex h-9 gap-[3px]">
      {Array.from({ length: to - from }, (_, i) => (
        <span key={i} className="flex-1 rounded-[5px] bg-primary-hover" />
      ))}
      <span
        className="absolute inset-y-0 origin-left animate-[llenar_500ms_cubic-bezier(0.2,0.8,0.3,1)_150ms_both] rounded-[5px] bg-cupo"
        style={{ left: percent(start - from), width: percent(end - start) }}
      />
    </div>
  );
}

/** Le paga al negocio, y es él quien dice si le llegó. */
async function InReview({ booking }: { booking: OwnBooking }) {
  const notice = noticeOf(await getChannels(), booking);
  return (
    <>
      <KeepFresh />
      <p>
        Págale el anticipo de {formatCents(booking.depositCents)} a {booking.businessName} y mándale
        el comprobante. ¿Ya lo hiciste? Solo espera a que lo confirme.
      </p>
      <SendReceipt booking={booking} notice={notice} />
      <CorrectEmail booking={booking} notice={notice} />
      <Link href={`/r/${booking.link}/pagar`} className={actionClass('secondary')}>
        Ver a dónde pagar
      </Link>
    </>
  );
}

function Unpaid({ booking }: { booking: OwnBooking }) {
  return (
    <>
      {/* El pago puede confirmarse unos segundos después de volver de Wompi. */}
      <meta httpEquiv="refresh" content="15" />
      <p>
        Paga antes de las {formatTime(booking.expiresAt!)} para no perder la hora. Si ya pagaste, la
        confirmación aparece aquí en un momento.
      </p>
      <Link href={`/r/${booking.link}/pagar`} className={actionClass('primary')}>
        Pagar {formatCents(booking.depositCents)}
      </Link>
    </>
  );
}

/** Para acordar algo con el negocio: llegar tarde, una devolución, cambiar a última hora. */
function Contact({ booking }: { booking: OwnBooking }) {
  const url = contactUrl(booking);
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className={actionClass('link', 'self-start')}>
      Escribirle a {booking.businessName} por WhatsApp
    </a>
  );
}

/** Por si lo escribió mal: ahí le llegan los avisos y con él encuentra su reserva. */
function CorrectEmail({ booking, notice }: { booking: OwnBooking; notice: string | null }) {
  const { email } = booking.customer;
  if (!email || !booking.canCorrectEmail) return null;
  const sends = notice === 'por correo';
  return (
    <CorrectContact
      kind="email"
      link={booking.link}
      value={email}
      label={sends ? 'Te avisamos al correo' : 'Tu correo es'}
      resends={sends && booking.status === 'confirmed'}
    />
  );
}

async function Ready({ booking }: { booking: OwnBooking }) {
  const { phone, email } = booking.customer;
  const channels = await getChannels();
  const notice = noticeOf(channels, booking);
  return (
    <>
      <p>
        {booking.paidCents > 0 && `Pagaste ${formatCents(booking.paidCents)}. `}
        {booking.balanceCents > 0 && `Al llegar pagas ${formatCents(booking.balanceCents)}. `}
        {booking.creditCents > 0 &&
          `Esta hora vale menos: el negocio te devuelve ${formatCents(booking.creditCents)}. `}
        {booking.canChange &&
          booking.depositCents === 0 &&
          'Si no puedes ir, cancélala antes de la hora. No tiene costo.'}
        {booking.canChange &&
          booking.depositCents > 0 &&
          `Hasta el ${formatMoment(booking.changeUntil)} puedes cambiarla, o cancelar y que te devuelvan el anticipo.`}
      </p>
      {phone && booking.canCorrectPhone && (
        <CorrectContact
          kind="phone"
          link={booking.link}
          value={formatPhone(phone)}
          label={channels.whatsapp ? 'Te llega por WhatsApp al' : 'Reservaste con el'}
          resends={channels.whatsapp}
        />
      )}
      {booking.canCorrectEmail ? (
        <CorrectEmail booking={booking} notice={notice} />
      ) : (
        notice === 'por correo' && (
          <p>
            Te enviamos la confirmación a <strong className="break-words">{email}</strong>. Si no la
            ves, mira en spam.
          </p>
        )
      )}
      {!notice && (
        <Note>
          Todavía no enviamos mensajes. Guarda esta página, o vuelve a verla en “Mis reservas” con tu{' '}
          {channels.codes === 'email' && email ? 'correo' : 'celular'}.
        </Note>
      )}
      <div className="flex flex-col gap-2.5">
        <ShareBooking
          text={shareText(booking)}
          image={`/r/${booking.link}/imagen?${new URLSearchParams({ v: booking.startTime })}`}
        />
        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={mapUrl(booking)}
            target="_blank"
            rel="noreferrer"
            className={actionClass('secondary', 'px-2')}
          >
            Cómo llegar
          </a>
          <a href={`/r/${booking.link}/calendario`} className={actionClass('secondary', 'px-2')}>
            Al calendario
          </a>
        </div>
      </div>
    </>
  );
}
