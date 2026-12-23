import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TurnPicker } from '@/components/booking/turn-picker';
import { CourtImage, photoUrl } from '@/components/court-image';
import { summarizeHours } from '@/components/wizard/summary';
import { courtKind } from '@/lib/courts';
import { dayKey, formatCents, formatDuration, formatMinute, isDay } from '@/lib/format';
import { ApiError, apiFetch } from '@/lib/server/api';
import { listCourts } from '@/lib/server/businesses';
import type { Business, FreeTurn } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Reserva una cancha | Cupo' };

export default async function BusinessPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ dia?: string }>;
}) {
  const { businessId } = await params;
  const { dia } = await searchParams;
  const today = dayKey(new Date());
  const day = isDay(dia) && dia >= today ? dia : today;

  let business: Business;
  try {
    business = await apiFetch<Business>(`/businesses/${businessId}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
  const [courts, free] = await Promise.all([
    listCourts(businessId),
    apiFetch<{ serviceId: string; turns: FreeTurn[] }[]>(`/agenda/${businessId}/free`, {
      query: { from: day, days: '1' },
    }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-7">
      <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
        {business.name}
      </h1>
      <p className="mt-1.5 text-muted-foreground">
        {business.address}, {business.city}
      </p>
      {courts.length > 0 && (
        <div className="mt-5 flex h-52 gap-2 overflow-hidden rounded-2xl sm:h-72">
          {[...courts]
            .sort((a, b) => Number(!!b.photoUpdatedAt) - Number(!!a.photoUpdatedAt))
            .slice(0, 3)
            .map((court) => (
              <CourtImage
                key={court.id}
                kind={court.kind}
                photo={photoUrl(court)}
                alt={court.name}
                className="flex-1"
              />
            ))}
        </div>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <section>
          <h2 className="mb-4 font-heading text-2xl font-semibold">Elige tu hora</h2>
          <TurnPicker
            businessId={businessId}
            day={day}
            today={today}
            courts={courts}
            free={free}
            depositPercentage={business.depositPercentage}
          />
        </section>
        <aside className="flex flex-col gap-6">
          {business.description && <p>{business.description}</p>}
          <section>
            <h2 className="border-b border-foreground pb-2 font-heading text-xl font-semibold">
              Canchas y precios
            </h2>
            {courts.map((court) => (
              <div key={court.id} className="flex justify-between gap-4 border-b py-3">
                <span>
                  <span className="block font-semibold">{court.name}</span>
                  <span className="block text-[15px] text-muted-foreground">
                    {courtKind(court.kind).label}, {formatDuration(court.durationMinutes)}
                  </span>
                </span>
                <span className="text-right">
                  <strong className="block">{formatCents(court.priceCents)}</strong>
                  {business.nightStartsAt !== null && court.nightPriceCents && (
                    <span className="block text-[15px] text-muted-foreground">
                      {formatCents(court.nightPriceCents)} desde las{' '}
                      {formatMinute(business.nightStartsAt)}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </section>
          <section>
            <h2 className="border-b border-foreground pb-2 font-heading text-xl font-semibold">
              Horario
            </h2>
            <p className="pt-3 text-muted-foreground">{summarizeHours(business.openingHours)}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
