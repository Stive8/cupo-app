import { BusinessGrid, citiesWithCourts } from '@/components/marketplace/business-grid';
import { CitySelect } from '@/components/marketplace/city-select';
import { apiFetch } from '@/lib/server/api';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';

export default async function SearchResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ ciudad?: string }>;
}) {
  const { ciudad } = await searchParams;
  const [all, nextFree] = await Promise.all([
    apiFetch<BusinessWithServices[]>('/businesses'),
    apiFetch<NextFree[]>('/agenda/next'),
  ]);
  const cities = citiesWithCourts(all);
  const city = cities.find(({ code }) => code === ciudad);
  const businesses = city ? all.filter(({ cityCode }) => cityCode === city.code) : all;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-8 sm:px-7">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
        {city ? `Canchas en ${city.name}` : 'Todas las canchas'}
      </h1>
      <div className="max-w-sm">
        <CitySelect key={city?.code} cities={cities} selected={city?.code} />
      </div>
      <BusinessGrid businesses={businesses} nextFree={nextFree} />
    </div>
  );
}
