import type { ReactNode } from 'react';
import Link from 'next/link';
import { LayoutGridIcon, ScissorsIcon } from 'lucide-react';
import { CourtIcon } from '@/components/court-image';
import { dayKey, plural } from '@/lib/format';
import { OPEN_VERTICALS, verticalBySlug, VERTICALS, type OpenVertical } from '@/lib/verticals';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';
import { BusinessGrid } from './business-grid';
import { CitySelect } from './city-select';
import { HangingSign } from './hanging-sign';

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
  children,
}: {
  businesses: BusinessWithServices[];
  nextFree: NextFree[];
  search: { ciudad?: string; tipo?: string };
  /** Lo que va antes de la lista. */
  children?: ReactNode;
}) {
  const cities = citiesOf(businesses);
  const city = cities.find(({ code }) => code === search.ciudad);
  const vertical = verticalBySlug(search.tipo);
  const shown = businesses.filter(
    (business) =>
      (!city || business.cityCode === city.code) && (!vertical || business.vertical === vertical),
  );
  const what = vertical ? VERTICALS[vertical].plural : 'Negocios';
  const today = dayKey(new Date());
  const openToday = shown.filter(({ id }) =>
    nextFree.some(
      ({ businessId, turns }) => businessId === id && dayKey(turns[0].startTime) === today,
    ),
  ).length;

  return (
    <>
      <section className="bg-cupo">
        <div className="mx-auto max-w-6xl px-5 pt-5 sm:px-7 sm:pt-10">
          <div className="grid grid-cols-[1fr_auto] items-start gap-x-3 sm:gap-x-10">
            <h1 className="letrero text-[clamp(72px,22vw,132px)] leading-[0.86]">¿Hay cupo?</h1>
            {openToday > 0 && (
              <HangingSign
                title="Sí hay"
                text={`Hoy, en ${plural(openToday, 'negocio', 'negocios')}`}
              />
            )}
            <p className="col-span-2 mt-4 max-w-lg text-lg leading-snug sm:col-span-1 sm:text-xl">
              Mira las horas libres y aparta con tu nombre y tu celular. Sin llamar y sin crear
              cuenta.
            </p>
          </div>
          <div className="mt-6 flex flex-col gap-4 sm:mt-10 sm:flex-row-reverse sm:items-end sm:justify-between">
            <div className="sm:w-72 sm:pb-3">
              <CitySelect
                key={city?.code}
                cities={cities}
                selected={city?.code}
                type={search.tipo}
              />
            </div>
            {/* Pestañas de carpeta: la elegida se une con la lista de abajo. */}
            <nav aria-label="Tipo de negocio" className="flex gap-1.5">
              {[null, ...OPEN_VERTICALS].map((each) => {
                const Icon = each ? ICONS[each] : LayoutGridIcon;
                return (
                  <Link
                    key={each}
                    href={homeLink(city?.code, each)}
                    scroll={false}
                    aria-current={each === vertical ? 'true' : undefined}
                    className="flex min-h-13 flex-1 items-center justify-center gap-2 rounded-t-xl bg-foreground/10 px-3 font-semibold transition-colors outline-none hover:bg-foreground/15 focus-visible:ring-3 focus-visible:ring-ring aria-[current=true]:bg-background sm:flex-none sm:px-6"
                  >
                    <Icon
                      className="size-5.5 shrink-0 max-[359px]:hidden"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    {each ? VERTICALS[each].plural : 'Todo'}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 pt-7 sm:px-7">
        <div className="mb-8 empty:hidden">{children}</div>
        <h2 className="letrero-2 mb-5">
          {what} en {city?.name ?? 'Colombia'}
        </h2>
        <BusinessGrid businesses={shown} nextFree={nextFree} />
      </section>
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
