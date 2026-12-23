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
  shareText,
  whatOf,
  withoutRehearsal,
  lateNightNote,
} from '@/lib/booking-text';
import {
  dayKey,
  formatCents,
  formatMoment,
  formatPhone,
  formatRelativeDay,
  formatTime,
  formatTimeRange,
} from '@/lib/format';
import { getBookingByLink } from '@/lib/server/bookings';
import { sendsWhatsApp } from '@/lib/server/channels';
import { IS_TRIAL } from '@/lib/server/site';
import type { OwnBooking } from '@/lib/types/api';
import { CancelBooking } from './cancel-booking';
import { CorrectPhone } from './correct-phone';
import { KeepFresh } from './keep-fresh';
import { ReportPayment } from './report-payment';
import { ShareBooking } from './share-booking';

export default async function BookingPage({ params }: { params: Promise<{ link: string }> }) {
  const booking = await getBookingByLink((await params).link);
  const { status, link, canReportPayment } = booking;
  const isReady = status === 'confirmed';
  const inReview = status === 'pending' && booking.awaitsAnswer;
  // Con un pago directo de por medio, lo que falte se arregla con el negocio.
  const isDisputed = status === 'cancelled' && (canReportPayment || !!booking.paymentReportedAt);

  const lateNight = lateNightNote(booking.day, booking.startTime);

  return (
    <div className="flex flex-col gap-5 pt-3">
      <section
        className={`flex flex-col gap-1 rounded-[14px] px-5 py-6 ${
          isReady
            ? 'origin-top animate-[colgar_700ms_cubic-bezier(0.2,0.8,0.3,1)_both] bg-primary text-white'
            : 'bg-muted'
        }`}
      >
        <h1
          className={isReady ? 'flex items-center gap-2 text-lg font-semibold' : 'mb-1 letrero-1'}
        >
          {isReady && <CheckIcon className="size-6 text-cupo" strokeWidth={3} aria-hidden="true" />}
          {bookingTitle(booking)}
        </h1>
        <p
          className={
            isReady ? 'letrero my-2 text-[44px] leading-[0.95] text-cupo' : 'text-lg font-semibold'
          }
        >
          {formatRelativeDay(dayKey(booking.startTime))}, {formatTimeRange(booking)}
        </p>
        {lateNight && <p className="font-semibold">{lateNight}</p>}
        <p>{whatOf(booking)}</p>
        <p>
          {booking.businessName}, {placeOf(booking)}
        </p>
      </section>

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
      {status === 'cancelled' && canReportPayment && (
        <div className="flex flex-col gap-3">
          <p>
            ¿Le pagaste al negocio y no alcanzaste a avisar? Si la hora sigue libre, la recuperas. Si
            no, el negocio sabrá que debe devolverte.
          </p>
          <ReportPayment link={link} variant="secondary" />
        </div>
      )}
      {(isReady ||
        inReview ||
        isDisputed ||
        status === 'completed' ||
        booking.refundCents > 0) && (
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
                keptCents={booking.cancelKeptCents}
                refundCents={booking.cancelRefundCents}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Dijo que ya pagó. Mientras el negocio responde no hay nada más que hacer. */
function InReview({ booking }: { booking: OwnBooking }) {
  return (
    <>
      <KeepFresh />
      <p>
        Le avisamos a {booking.businessName} que ya pagaste {formatCents(booking.depositCents)}. Tu
        hora está guardada: cuando confirme que le llegó, la reserva queda lista y lo ves aquí.
      </p>
      <Note>
        Guarda el comprobante del pago. También puedes volver a esta página en “Mis reservas”, con
        tu celular.
      </Note>
    </>
  );
}

function Unpaid({ booking }: { booking: OwnBooking }) {
  if (booking.hasDirectPayment) {
    return (
      <>
        <p>
          Paga antes de las {formatTime(booking.expiresAt!)} para no perder la hora. Si ya le pagaste
          al negocio, solo falta que le avises.
        </p>
        <ReportPayment link={booking.link} />
        <Link href={`/r/${booking.link}/pagar`} className={actionClass('secondary')}>
          Ver a dónde pagar
        </Link>
      </>
    );
  }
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

async function Ready({ booking }: { booking: OwnBooking }) {
  const { phone } = booking.customer;
  const whatsapp = await sendsWhatsApp();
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
        <CorrectPhone link={booking.link} phone={formatPhone(phone)} sendsWhatsApp={whatsapp} />
      )}
      {!whatsapp && (
        <Note>
          Todavía no enviamos mensajes. Guarda esta página, o vuelve a verla en “Mis reservas” con
          tu celular.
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
