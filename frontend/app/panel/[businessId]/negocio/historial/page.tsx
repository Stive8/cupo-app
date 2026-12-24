import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { actionClass, Detail, SectionTitle } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { EventList } from '@/components/panel/event-list';
import { SOURCES } from '@/lib/booking-history';
import { bookedName } from '@/lib/booking-text';
import { formatDateTime } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import type { BookingSource, BusinessHistory } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Historial | Reservanza' };

export default async function HistoryPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);
  if (!business.isOwner) redirect(`/panel/${businessId}`);
  const { events, sources } = await apiFetch<BusinessHistory>(
    `/bookings/business/${businessId}/history`,
    { token },
  );

  return (
    <>
      <div>
        <GoLink href={`/panel/${businessId}/negocio`} className={actionClass('link', '-ml-1')}>
          Volver a Mi negocio
        </GoLink>
        <h1 className="titulo-1">Historial</h1>
        <p className="text-muted-foreground">
          Quién reservó, cambió, cobró o canceló, y cuándo. Solo lo ves tú.
        </p>
      </div>
      <div className="max-w-[680px]">
        <SectionTitle>Por dónde llegan</SectionTitle>
        <p className="py-2.5 text-muted-foreground">
          Reservas de los últimos 30 días, sin contar las canceladas.
        </p>
        <div className="flex flex-col gap-1.5">
          {(Object.keys(SOURCES) as BookingSource[]).map((source) => (
            <Detail key={source} label={SOURCES[source]}>
              {sources[source]}
            </Detail>
          ))}
        </div>
      </div>
      <div className="max-w-[680px]">
        <SectionTitle>Lo último que pasó</SectionTitle>
        {events.length > 0 ? (
          <EventList
            events={events}
            about={({ booking }) =>
              `${booking.customerName}. ${bookedName(booking)}, ${formatDateTime(booking.startTime).toLowerCase()}`
            }
          />
        ) : (
          <p className="pt-2.5 text-muted-foreground">
            Aquí aparece cada reserva nueva y lo que le pase.
          </p>
        )}
      </div>
    </>
  );
}
