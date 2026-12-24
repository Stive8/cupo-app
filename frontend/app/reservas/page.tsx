import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { actionClass, SectionTitle } from '@/components/kit';
import { bookedName, bookingTitle } from '@/lib/booking-text';
import { dayKey, formatRelativeDay, formatTimeRange } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import { getSession } from '@/lib/server/session';
import type { OwnBooking } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Mis reservas | Reservanza' };

export default async function MyBookingsPage() {
  const session = await getSession();
  if (session?.role !== 'customer') redirect('/entrar');

  const bookings = await apiFetch<OwnBooking[]>('/bookings/me', { token: session.token });
  // Una vencida sigue arriba mientras el negocio no diga si le llegó el pago.
  const isNext = ({ status, awaitsAnswer }: OwnBooking) =>
    status === 'pending' || status === 'confirmed' || awaitsAnswer;
  const next = bookings.filter(isNext);
  const past = bookings.filter((booking) => !isNext(booking)).reverse();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-5 py-8">
      <h1 className="titulo-1">Mis reservas</h1>
      {next.length === 0 ? (
        <>
          <p className="text-muted-foreground">No tienes reservas próximas.</p>
          <Link href="/" className={actionClass('primary')}>
            Reservar
          </Link>
        </>
      ) : (
        next.map((booking) => <BookingCard key={booking.id} booking={booking} />)
      )}
      {past.length > 0 && (
        <>
          <div className="mt-4">
            <SectionTitle>Anteriores</SectionTitle>
          </div>
          {past.map((booking) => (
            <BookingCard key={booking.id} booking={booking} />
          ))}
        </>
      )}
    </div>
  );
}

function BookingCard({ booking }: { booking: OwnBooking }) {
  return (
    <Link
      href={`/r/${booking.link}`}
      className="rounded-tarjeta border border-line p-4 outline-none hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <strong className="block titulo-2">
        {formatRelativeDay(dayKey(booking.startTime))}, {formatTimeRange(booking)}
      </strong>
      <span className="block">
        {booking.businessName}, {bookedName(booking)}
      </span>
      {booking.status !== 'confirmed' && (
        <span className="text-muted-foreground">{bookingTitle(booking)}</span>
      )}
    </Link>
  );
}
