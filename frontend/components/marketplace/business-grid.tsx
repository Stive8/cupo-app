import Link from 'next/link';
import { BarberImage } from '@/components/barber-pole';
import { CourtImage, photoUrl } from '@/components/court-image';
import { byName, courtKind } from '@/lib/courts';
import { dayKey, formatCents, formatTime } from '@/lib/format';
import { hasStaff, VERTICALS } from '@/lib/verticals';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';

export function BusinessGrid({
  businesses,
  nextFree,
}: {
  businesses: BusinessWithServices[];
  nextFree: NextFree[];
}) {
  if (businesses.length === 0) {
    return (
      <p className="py-10 text-lg text-muted-foreground">
        Todavía no hay negocios de este tipo aquí. Prueba con otra ciudad.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {businesses.map((business) => (
        <BusinessCard
          key={business.id}
          business={business}
          next={nextFree.find(({ businessId }) => businessId === business.id)}
        />
      ))}
    </div>
  );
}

function BusinessCard({ business, next }: { business: BusinessWithServices; next?: NextFree }) {
  const { services } = business;
  const isBarbershop = hasStaff(business);
  const courts = [...services].sort(byName);
  const cover = courts.find((court) => court.photoUpdatedAt) ?? courts[0];
  const kinds = isBarbershop
    ? [VERTICALS.barbershop.name]
    : [...new Set(courts.map((service) => courtKind(service.kind).label))];
  // Vienen de la más barata a la más cara.
  const cheapest = services[0];
  return (
    <article>
      <Link href={`/negocios/${business.id}`} className="group block">
        {isBarbershop ? (
          <BarberImage className="aspect-3/2 w-full rounded-2xl" />
        ) : (
          <CourtImage
            kind={cover?.kind ?? null}
            photo={cover && photoUrl(cover)}
            className="aspect-3/2 rounded-2xl"
          />
        )}
        <h3 className="mt-3 truncate text-lg font-bold group-hover:underline">{business.name}</h3>
        <p className="text-muted-foreground">
          {business.city}
          {kinds.length > 0 && `. ${kinds.join(', ')}`}
        </p>
        {cheapest && (
          <p className="mt-0.5">
            Desde <strong>{formatCents(cheapest.priceCents)}</strong>
            {!isBarbershop && ' por partido'}
          </p>
        )}
      </Link>
      {next && (
        <NextHours
          next={next}
          what={isBarbershop ? next.serviceName : courtKind(next.kind).label}
        />
      )}
    </article>
  );
}

/** Un toque en una hora llega a la reserva con el tipo, el día y la hora ya puestos. */
function NextHours({ next: { businessId, turns }, what }: { next: NextFree; what: string }) {
  const isToday = dayKey(turns[0].startTime) === dayKey(new Date());
  return (
    <div className="mt-2.5">
      <p className="mb-1.5 font-semibold">
        {isToday ? 'Hoy' : 'Mañana'} hay cupo para {what.toLowerCase()}
      </p>
      <div className="flex flex-wrap gap-2">
        {turns.map(({ serviceId, startTime }) => (
          <Link
            key={startTime}
            href={`/negocios/${businessId}?${new URLSearchParams({ tipo: serviceId, inicio: startTime })}`}
            className="inline-flex min-h-11 items-center rounded-[10px] border border-input px-3.5 font-semibold outline-none hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            {formatTime(startTime)}
          </Link>
        ))}
      </div>
    </div>
  );
}
