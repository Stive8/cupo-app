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
            <div className="max-w-2xl">
              <h2 className="letrero-1">
                <span className="block">¿Tienes un negocio?</span> Que se sepa que hay cupo
              </h2>
              <p className="mt-1.5 text-pretty text-white/85">
                Aunque hoy anotes en un cuaderno, por WhatsApp o atiendas a quien va llegando.
                Empezar es gratis.
              </p>
            </div>
            <Link
              href="/para-negocios"
              className={actionClass('primary', 'bg-cupo text-foreground hover:bg-cupo-hover')}
            >
              Traer mi negocio
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
