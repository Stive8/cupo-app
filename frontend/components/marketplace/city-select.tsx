'use client';

import { useRouter } from 'next/navigation';
import { SelectField } from '@/components/kit';

/** Solo las ciudades donde ya hay canchas, para no llevar a una lista vacía. */
export function CitySelect({
  cities,
  selected,
}: {
  cities: { code: string; name: string }[];
  selected?: string;
}) {
  const router = useRouter();
  return (
    <SelectField
      label="¿En qué ciudad juegas?"
      value={selected ?? ''}
      onChange={({ target }) =>
        router.push(target.value ? `/buscar?ciudad=${target.value}` : '/buscar')
      }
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
