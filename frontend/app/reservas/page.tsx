import { requireRole } from '@/lib/server/session';
import { apiFetch } from '@/lib/server/api';
import { FormError } from '@/components/form-error';
import { TripsTabs } from '@/components/booking/trips-tabs';
import type { BookingView } from '@/lib/types/api';
import { cancelBookingAction } from './actions';

export default async function MyBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const session = await requireRole('customer');
  const bookings = await apiFetch<BookingView[]>('/bookings/me', { token: session.token });

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-7">
      <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
        Mis reservas
      </h1>
      <p className="mb-6 mt-1.5 text-[15px] text-muted-foreground">
        Gestiona tus próximas citas y revisa tu historial.
      </p>
      <FormError message={error} />
      <TripsTabs bookings={bookings} cancelBookingAction={cancelBookingAction} />
    </div>
  );
}
