import { forgetLastBooking } from '@/app/actions';
import { Action, actionClass } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { bookedName, bookingTitle, isUpcoming } from '@/lib/booking-text';
import { dayKey, formatRelativeDay, formatTimeRange } from '@/lib/format';
import type { OwnBooking } from '@/lib/types/api';

/** La reserva que viene o, si ya pasó, volver a reservar en el mismo lugar. */
export function LastBooking({ booking }: { booking: OwnBooking }) {
  const isNext = isUpcoming(booking);
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-tarjeta bg-muted p-4.5 sm:px-6">
      <div className="min-w-0">
        <h2 className="font-semibold">
          {isNext ? 'Tu próxima reserva' : 'Tu última reserva fue en'}
        </h2>
        <p className="titulo-2">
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
