import Link from 'next/link';
import { CourtImage, photoUrl } from '@/components/court-image';
import { byName, courtKind } from '@/lib/courts';
import { formatCents } from '@/lib/format';
import type { BusinessWithServices } from '@/lib/types/api';

export function BusinessGrid({ businesses }: { businesses: BusinessWithServices[] }) {
  if (businesses.length === 0) {
    return (
      <p className="py-10 text-lg text-muted-foreground">
        Todavía no hay canchas publicadas aquí. Prueba con otra ciudad.
      </p>
    );
  }
  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {businesses.map((business) => {
        const { services } = business;
        const courts = [...services].sort(byName);
        const cover = courts.find((court) => court.photoUpdatedAt) ?? courts[0];
        const kinds = [...new Set(courts.map((service) => courtKind(service.kind).label))];
        // Vienen de la más barata a la más cara.
        const cheapest = services[0];
        return (
          <Link key={business.id} href={`/negocios/${business.id}`} className="group">
            <CourtImage
              kind={cover?.kind ?? null}
              photo={cover && photoUrl(cover)}
              className="aspect-3/2 rounded-2xl"
            />
            <h3 className="mt-3 truncate text-lg font-bold group-hover:underline">
              {business.name}
            </h3>
            <p className="text-muted-foreground">
              {business.city}
              {kinds.length > 0 && `. ${kinds.join(', ')}`}
            </p>
            {cheapest && (
              <p className="mt-0.5">
                Desde <strong>{formatCents(cheapest.priceCents)}</strong> por partido
              </p>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/** Ciudades con canchas publicadas, en orden alfabético. */
export function citiesWithCourts(businesses: BusinessWithServices[]) {
  const cities = new Map(
    businesses.flatMap(({ cityCode, city }) => (cityCode ? [[cityCode, city] as const] : [])),
  );
  return [...cities]
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
