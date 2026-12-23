import type { ReactNode } from 'react';
import Link from 'next/link';
import { plural } from '@/lib/format';
import { isToday } from '@/lib/schedule';
import { OPEN_VERTICALS, verticalBySlug, VERTICALS, type OpenVertical } from '@/lib/verticals';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';
import { BusinessGrid } from './business-grid';
import { CitySelect } from './city-select';
import { DayStripLegend } from './day-strip';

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
  const openToday = shown.filter((business) =>
    nextFree.some(
      ({ businessId, turns }) => businessId === business.id && isToday(business, turns),
    ),
  ).length;

  return (
    <>
      <section className="overflow-hidden bg-primary text-white">
        <div className="mx-auto max-w-6xl px-5 pt-3 pb-8 sm:px-7 sm:pt-6 sm:pb-14">
          {/* El símbolo de Cupo en grande: el anillo sigue hasta el borde y el buscador lo llena. */}
          <div className="mr-[calc(50%-50vw)] grid items-center gap-6 rounded-l-[58px] border-24 border-r-0 border-primary-hover py-6 pl-5 md:grid-cols-[1.1fr_1fr] md:gap-10 md:rounded-l-[110px] md:border-40 md:border-r-0 md:py-14 md:pl-12">
            <div className="pr-4">
              <h1 className="titulo text-[clamp(38px,12vw,47px)] leading-[1.05] tracking-[-0.045em] whitespace-nowrap md:text-[clamp(56px,7vw,80px)]">
                ¿Hay cupo?
              </h1>
              {openToday > 0 && (
                <p className="mt-2 text-lg font-semibold text-cupo sm:text-xl">
                  Sí, hoy en {plural(openToday, 'negocio', 'negocios')}
                </p>
              )}
              <p className="mt-2 max-w-md text-lg leading-snug text-on-primary-muted sm:text-xl">
                Mira las horas libres y aparta con tu nombre y tu celular. Sin crear cuenta.
              </p>
            </div>
            <div className="rounded-l-2xl bg-cupo py-3 pr-[max(1.25rem,calc(50vw-36rem+1.75rem))] pl-3 text-foreground md:py-5 md:pl-5">
              <CitySelect
                key={city?.code}
                cities={cities}
                selected={city?.code}
                type={search.tipo}
              />
              <nav aria-label="Tipo de negocio" className="mt-2 flex gap-0.5">
                {[null, ...OPEN_VERTICALS].map((each) => (
                  <Link
                    key={each}
                    href={homeLink(city?.code, each)}
                    scroll={false}
                    aria-current={each === vertical ? 'true' : undefined}
                    className="flex min-h-11 flex-auto items-center justify-center rounded-hora px-2.5 font-semibold transition-colors outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring aria-[current=true]:bg-foreground aria-[current=true]:text-white"
                  >
                    {each ? VERTICALS[each].plural : 'Todo'}
                  </Link>
                ))}
              </nav>
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 pt-7 sm:px-7">
        <div className="mb-8 empty:hidden">{children}</div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 md:mb-4">
          <h2 className="titulo-2">
            {what} en {city?.name ?? 'Colombia'}
          </h2>
          {shown.length > 0 && <DayStripLegend />}
        </div>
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
