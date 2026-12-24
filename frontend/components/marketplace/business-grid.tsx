import { TextLink } from '@/components/info';
import { GoLink } from '@/components/nav/going';
import { CourtStrip, photoUrl } from '@/components/court-image';
import { Reviewed } from '@/components/reviewed';
import { DayStrip } from './day-strip';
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
    <div className="grid grid-cols-1 gap-x-10 divide-y sm:grid-cols-2 sm:gap-y-10 sm:divide-y-0 lg:grid-cols-3">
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
  const photos = courts.filter(({ photoUpdatedAt }) => photoUpdatedAt);
  return (
    <MarketplaceVisit businessId={business.id}>
      <GoLink
        href={`/negocios/${business.id}`}
        way="seguir"
        className="group block rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-4"
      >
        {photos.length > 0 && (
          <CourtStrip
            courts={photos.map((court) => ({ ...court, photo: photoUrl(court) }))}
            className="mb-3.5 aspect-2/1 w-full rounded-tarjeta"
          />
        )}
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="titulo text-xl leading-tight tracking-[-0.02em] break-words group-hover:text-primary">
            {business.name}
          </h3>
          {cheapest && (
            <p className="shrink-0">
              Desde <strong className="font-semibold">{formatCents(cheapest.priceCents)}</strong>
            </p>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
          <p className="min-w-0 text-muted-foreground">
            {business.city}
            {kinds.length > 0 && `. ${kinds.join(', ')}`}
          </p>
          {business.reviewedAt && <Reviewed />}
        </div>
      </GoLink>
      {next ? (
        <NextHours
          next={next}
          today={isToday(business, next.turns)}
          what={isBarbershop ? next.serviceName : courtKind(next.kind).label}
        />
      ) : (
        <p className="mt-3 text-muted-foreground">
          No quedan horas hoy ni mañana. Ábrelo para ver otros días.
        </p>
      )}
    </MarketplaceVisit>
  );
}

/** Un toque en una hora llega a la reserva con el tipo, el día y la hora ya puestos. */
function NextHours({
  next: { businessId, turns, day },
  today,
  what,
}: {
  next: NextFree;
  today: boolean;
  what: string;
}) {
  return (
    <div className="mt-3">
      <p className="mb-2 font-semibold">
        {today ? 'Hoy' : 'Mañana'} hay espacio para {what.toLowerCase()}
      </p>
      {day && <DayStrip day={day} />}
      <div className="mt-3 flex gap-1.5">
        {turns.map(({ serviceId, startTime }) => (
          <GoLink
            key={startTime}
            way="seguir"
            href={`/negocios/${businessId}?${new URLSearchParams({ tipo: serviceId, inicio: startTime })}`}
            className="hora flex-1"
          >
            {formatTime(startTime)}
          </GoLink>
        ))}
      </div>
    </div>
  );
}
