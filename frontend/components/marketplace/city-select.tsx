'use client';

import { useRouter } from 'next/navigation';
import { SelectField } from '@/components/kit';

/** Solo las ciudades donde ya hay negocios, para no llevar a una lista vacía. */
export function CitySelect({
  cities,
  selected,
  type,
}: {
  cities: { code: string; name: string }[];
  selected?: string;
  /** Tipo de negocio elegido, para no perderlo al cambiar de ciudad. */
  type?: string;
}) {
  const router = useRouter();
  return (
    <SelectField
      label="¿En qué ciudad?"
      hideLabel
      className="rounded-hora border-0 text-lg font-semibold"
      value={selected ?? ''}
      onChange={({ target }) => {
        const query = new URLSearchParams({
          ...(target.value && { ciudad: target.value }),
          ...(type && { tipo: type }),
        });
        router.push(query.size ? `/?${query}` : '/', { scroll: false });
      }}
    >
      <option value="">Todas las ciudades</option>
      {cities.map(({ code, name }) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </SelectField>
  );
}
