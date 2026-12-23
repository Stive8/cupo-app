import { forgetLastBooking } from '@/app/actions';
import { Action, actionClass } from '@/components/kit';
import { ReportPayment } from '@/app/r/[link]/report-payment';
import { GoLink } from '@/components/nav/going';
import { bookedName, bookingTitle, isUpcoming } from '@/lib/booking-text';
import { dayKey, formatRelativeDay, formatTime, formatTimeRange } from '@/lib/format';
import type { OwnBooking } from '@/lib/types/api';

/** La reserva que viene o, si ya pasó, volver a reservar en el mismo lugar. */
export function LastBooking({ booking }: { booking: OwnBooking }) {
  const isNext = isUpcoming(booking);
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[14px] bg-muted p-4.5 sm:px-6">
      <div className="min-w-0">
        <h2 className="font-semibold">
          {isNext ? 'Tu próxima reserva' : 'Tu última reserva fue en'}
        </h2>
        <p className="letrero-2">
          {isNext
            ? `${formatRelativeDay(dayKey(booking.startTime))}, ${formatTimeRange(booking)}`
            : booking.businessName}
        </p>
        <p className="text-muted-foreground">
          {isNext ? `${booking.businessName}, ${bookedName(booking)}` : bookedName(booking)}
          {isNext && booking.status === 'pending' && `. ${bookingTitle(booking)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <GoLink
          href={isNext ? `/r/${booking.link}` : `/negocios/${booking.businessId}`}
          className={actionClass('primary')}
        >
          {isNext ? 'Ver mi reserva' : 'Reservar otra vez'}
        </GoLink>
        <form action={forgetLastBooking}>
          <Action type="submit" variant="link">
            Quitar de aquí
          </Action>
        </form>
      </div>
    </section>
  );
}

/** Al ir a pagar en otra app se pudo cerrar la página: aquí avisa sin tener que buscarla. */
export function UnreportedPayment({ booking }: { booking: OwnBooking }) {
  const { status, expiresAt, link } = booking;
  const isHeld = status === 'pending' && !!expiresAt;
  return (
    <section className="bg-notice text-notice-foreground">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4.5 sm:px-7">
        <div className="min-w-0 flex-1 basis-70">
          <h2 className="letrero-2">¿Ya le pagaste a {booking.businessName}?</h2>
          <p>
            {bookedName(booking)}, {formatRelativeDay(dayKey(booking.startTime)).toLowerCase()},{' '}
            {formatTimeRange(booking)}
          </p>
          <p className="font-semibold">
            {isHeld
              ? `Avísale antes de las ${formatTime(expiresAt)} para no perder la hora.`
              : 'Se pasó el tiempo, pero si pagaste todavía puedes avisar.'}
          </p>
        </div>
        <div className="flex flex-col gap-1 max-sm:w-full">
          <ReportPayment link={link} />
          <div className="flex flex-wrap justify-center gap-x-5">
            <GoLink
              href={isHeld ? `/r/${link}/pagar` : `/r/${link}`}
              className={actionClass('link')}
            >
              {isHeld ? 'Ver a dónde pagar' : 'Ver la reserva'}
            </GoLink>
            {!isHeld && (
              <form action={forgetLastBooking}>
                <Action type="submit" variant="link">
                  No pagué
                </Action>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
