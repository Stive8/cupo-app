import Link from 'next/link';
import { LayoutGridIcon, ScissorsIcon } from 'lucide-react';
import { CourtIcon } from '@/components/court-image';
import { cn } from '@/lib/utils';
import { OPEN_VERTICALS, verticalBySlug, VERTICALS, type OpenVertical } from '@/lib/verticals';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';
import { BusinessGrid } from './business-grid';
import { CitySelect } from './city-select';

const ICONS = { sports_field: CourtIcon, barbershop: ScissorsIcon };

const homeLink = (city: string | undefined, vertical: OpenVertical | null) => {
  const query = new URLSearchParams({
    ...(city && { ciudad: city }),
    ...(vertical && { tipo: VERTICALS[vertical].slug }),
  });
  return query.size ? `/?${query}` : '/';
};

/** Ciudad, tipo de negocio y los negocios que hay. Todo queda en el enlace. */
export function Browse({
  businesses,
  nextFree,
  search,
}: {
  businesses: BusinessWithServices[];
  nextFree: NextFree[];
  search: { ciudad?: string; tipo?: string };
}) {
  const cities = citiesOf(businesses);
  const city = cities.find(({ code }) => code === search.ciudad);
  const vertical = verticalBySlug(search.tipo);
  const shown = businesses.filter(
    (business) =>
      (!city || business.cityCode === city.code) && (!vertical || business.vertical === vertical),
  );
  const what = vertical ? VERTICALS[vertical].plural : 'Negocios';

  return (
    <>
      <div className="max-w-xl">
        <CitySelect key={city?.code} cities={cities} selected={city?.code} type={search.tipo} />
      </div>
      <nav
        aria-label="Tipo de negocio"
        className="mt-6 flex gap-1 overflow-x-auto border-b [scrollbar-width:none]"
      >
        {[null, ...OPEN_VERTICALS].map((each) => {
          const Icon = each ? ICONS[each] : LayoutGridIcon;
          return (
            <Link
              key={each}
              href={homeLink(city?.code, each)}
              scroll={false}
              aria-current={each === vertical ? 'true' : undefined}
              className={cn(
                'flex min-w-21 flex-col items-center gap-1.5 rounded-t-lg border-b-3 border-transparent px-1.5 pt-2 pb-2.5 font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:bg-accent',
                'aria-[current=true]:border-primary aria-[current=true]:text-primary',
              )}
            >
              <Icon className="size-6.5" strokeWidth={1.8} aria-hidden="true" />
              {each ? VERTICALS[each].plural : 'Todo'}
            </Link>
          );
        })}
      </nav>
      <h2 className="mt-7 mb-4 font-heading text-2xl font-semibold tracking-tight">
        {city ? `${what} en ${city.name}` : `${what} para reservar`}
      </h2>
      <BusinessGrid businesses={shown} nextFree={nextFree} />
    </>
  );
}

/** Ciudades con negocios publicados, en orden alfabético. */
function citiesOf(businesses: BusinessWithServices[]) {
  const cities = new Map(
    businesses.flatMap(({ cityCode, city }) => (cityCode ? [[cityCode, city] as const] : [])),
  );
  return [...cities]
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
