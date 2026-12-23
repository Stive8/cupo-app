'use client';

import { useRouter } from 'next/navigation';

/** Solo aparece cuando alguien maneja más de un negocio. */
export function BusinessSwitcher({
  current,
  businesses,
}: {
  current: string;
  businesses: { id: string; name: string }[];
}) {
  const router = useRouter();
  return (
    <select
      aria-label="Cambiar de negocio"
      value={current}
      onChange={(event) => router.push(`/panel/${event.target.value}`)}
      className="ml-auto h-11 max-w-56 min-w-0 cursor-pointer truncate rounded-[10px] border border-input bg-background px-3 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      {businesses.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}
