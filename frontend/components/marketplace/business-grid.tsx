import { TextLink } from '@/components/info';
import { GoLink } from '@/components/nav/going';
import { Storefront } from '@/components/storefront';
import { MarketplaceVisit } from './marketplace-visit';
import { byName, courtKind } from '@/lib/courts';
import { formatCents, formatTime } from '@/lib/format';
import { isToday } from '@/lib/schedule';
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
        Todavía no hay negocios de este tipo aquí. Prueba con otra ciudad. ¿Tienes uno?{' '}
        <TextLink href="/para-negocios">Que sea el primero</TextLink>.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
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
  const kinds = isBarbershop
    ? [VERTICALS.barbershop.name]
    : [...new Set(courts.map((service) => courtKind(service.kind).label))];
  // Vienen de la más barata a la más cara.
  const cheapest = services[0];
  return (
    <MarketplaceVisit businessId={business.id}>
      <GoLink
        href={`/negocios/${business.id}`}
        way="seguir"
        className="group block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
      >
        <h3>
          <Storefront business={business} services={services} className="aspect-16/9 w-full" />
        </h3>
        <div className="mt-2.5 flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-muted-foreground">
            {business.city}
            {kinds.length > 0 && `. ${kinds.join(', ')}`}
          </p>
          {cheapest && (
            <p className="shrink-0">
              Desde <strong>{formatCents(cheapest.priceCents)}</strong>
            </p>
          )}
        </div>
      </GoLink>
      {next && (
        <NextHours
          next={next}
          today={isToday(business, next.turns)}
          what={isBarbershop ? next.serviceName : courtKind(next.kind).label}
        />
      )}
    </MarketplaceVisit>
  );
}

/** Un toque en una hora llega a la reserva con el tipo, el día y la hora ya puestos. */
function NextHours({
  next: { businessId, turns },
  today,
  what,
}: {
  next: NextFree;
  today: boolean;
  what: string;
}) {
  return (
    <div className="mt-2.5">
      <p className="mb-2 font-semibold">
        {today ? 'Hoy' : 'Mañana'} hay cupo para {what.toLowerCase()}
      </p>
      <div className="flex flex-wrap gap-2">
        {turns.map(({ serviceId, startTime }) => (
          <GoLink
            key={startTime}
            way="seguir"
            href={`/negocios/${businessId}?${new URLSearchParams({ tipo: serviceId, inicio: startTime })}`}
            className="tablita flex-1"
          >
            {formatTime(startTime)}
          </GoLink>
        ))}
      </div>
    </div>
  );
}
