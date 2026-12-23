import Link from 'next/link';
import { actionClass } from '@/components/kit';
import { Browse } from '@/components/marketplace/browse';
import { getSession } from '@/lib/server/session';
import { apiFetch } from '@/lib/server/api';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ ciudad?: string; tipo?: string }>;
}) {
  const [search, session, businesses, nextFree] = await Promise.all([
    searchParams,
    getSession(),
    apiFetch<BusinessWithServices[]>('/businesses'),
    apiFetch<NextFree[]>('/agenda/next'),
  ]);

  return (
    <>
      <Browse businesses={businesses} nextFree={nextFree} search={search} />

      {(!session || session.role === 'customer') && (
        <section className="mt-16 bg-primary text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-5 py-9 sm:px-7">
            <div>
              <h2 className="letrero-1">¿Tu negocio atiende con reserva?</h2>
              <p className="mt-1.5 text-white/85">
                Publícalo gratis y recibe las reservas en tu agenda.
              </p>
            </div>
            <Link
              href="/register"
              className={actionClass('primary', 'bg-cupo text-foreground hover:bg-cupo-hover')}
            >
              Publicar mi negocio
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
