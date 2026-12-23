import Link from 'next/link';
import { CheckIcon } from 'lucide-react';
import { actionClass } from '@/components/kit';
import { bookingTitle, cancelledNote } from '@/lib/booking-text';
import { courtKind } from '@/lib/courts';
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
import type { OwnBooking } from '@/lib/types/api';
import { CancelBooking } from './cancel-booking';
import { CorrectPhone } from './correct-phone';

const placeOf = (booking: OwnBooking) => `${booking.businessAddress}, ${booking.businessCity}`;

const whatOf = (booking: OwnBooking) =>
  `${courtKind(booking.serviceKind).label}, ${booking.serviceName}`;

const mapUrl = (booking: OwnBooking) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({
    api: '1',
    query: `${booking.businessName}, ${placeOf(booking)}, Colombia`,
  })}`;

/** Para el grupo va la cita, nunca este enlace: con él cualquiera podría cancelar. */
const shareUrl = (booking: OwnBooking) =>
  `https://wa.me/?text=${encodeURIComponent(
    [
      `Jugamos en ${booking.businessName}`,
      `${formatRelativeDay(dayKey(booking.startTime))}, ${formatTimeRange(booking)}`,
      whatOf(booking),
      placeOf(booking),
      mapUrl(booking),
    ].join('\n'),
  )}`;

export default async function BookingPage({ params }: { params: Promise<{ link: string }> }) {
  const booking = await getBookingByLink((await params).link);
  const { status, link } = booking;
  const isReady = status === 'confirmed';

  return (
    <div className="flex flex-col gap-5 pt-3">
      <section
        className={`flex flex-col gap-1 rounded-[18px] px-5 py-6 ${
          isReady ? 'bg-primary text-primary-foreground' : 'bg-muted'
        }`}
      >
        {isReady && <CheckIcon className="mb-1 size-10" strokeWidth={2.4} aria-hidden="true" />}
        <h1 className="mb-1 font-heading text-3xl leading-tight font-semibold tracking-tight">
          {bookingTitle(booking)}
        </h1>
        <p className="text-lg font-semibold">
          {formatRelativeDay(dayKey(booking.startTime))}, {formatTimeRange(booking)}
        </p>
        <p>{whatOf(booking)}</p>
        <p>
          {booking.businessName}, {placeOf(booking)}
        </p>
      </section>

      {status === 'pending' && <Unpaid booking={booking} />}
      {isReady && <Ready booking={booking} />}
      {status === 'completed' && <p>Pagaste {formatCents(booking.paidCents)}.</p>}
      {status === 'cancelled' && <p>{cancelledNote(booking)}</p>}
      {(status === 'completed' || status === 'cancelled') && (
        <Link href={`/negocios/${booking.businessId}`} className={actionClass('primary')}>
          Reservar otra vez
        </Link>
      )}

      {(booking.canChange || booking.canCancel) && (
        <div className="border-t pt-3">
          {isReady && !booking.canChange && (
            <p className="mb-1 text-[15px] text-muted-foreground">
              Falta menos de un día: para cambiar la hora, habla con el negocio.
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
                isPaid={isReady}
                paidCents={booking.paidCents}
                refundCents={booking.cancelRefundCents}
              />
            )}
          </div>
        </div>
      )}
    </div>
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

function Ready({ booking }: { booking: OwnBooking }) {
  const { phone } = booking.customer;
  return (
    <>
      <p>
        Pagaste {formatCents(booking.paidCents)}.{' '}
        {booking.balanceCents > 0 && `Al llegar pagas ${formatCents(booking.balanceCents)}. `}
        {booking.canChange &&
          `Hasta el ${formatMoment(booking.changeUntil)} puedes cambiarla, o cancelar y que te devuelvan el anticipo.`}
      </p>
      {phone && <CorrectPhone link={booking.link} phone={formatPhone(phone)} />}
      <div className="flex flex-col gap-2.5">
        <a
          href={shareUrl(booking)}
          target="_blank"
          rel="noreferrer"
          className={actionClass('primary')}
        >
          Avisar al grupo por WhatsApp
        </a>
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
