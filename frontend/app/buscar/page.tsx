import { redirect } from 'next/navigation';

/** La búsqueda ahora vive en la portada; esto mantiene vivos los enlaces viejos. */
export default async function OldSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ ciudad?: string }>;
}) {
  const { ciudad } = await searchParams;
  redirect(ciudad ? `/?${new URLSearchParams({ ciudad })}` : '/');
}
