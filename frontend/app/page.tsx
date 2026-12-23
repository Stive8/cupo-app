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
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-7">
      <div className="max-w-xl">
        <h1 className="font-heading text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
          ¿Qué quieres reservar?
        </h1>
        <p className="mt-4 mb-5 text-[17px] text-muted-foreground">
          Mira las horas libres y aparta con tu nombre y tu celular. Sin crear cuenta.
        </p>
      </div>
      <Browse businesses={businesses} nextFree={nextFree} search={search} />

      {(!session || session.role === 'customer') && (
        <section className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-accent px-6 py-6">
          <div>
            <h2 className="font-heading text-xl font-semibold">¿Tu negocio atiende con reserva?</h2>
            <p className="text-muted-foreground">
              Publícalo gratis y recibe las reservas en tu agenda.
            </p>
          </div>
          <Link href="/register" className={actionClass('primary')}>
            Publicar mi negocio
          </Link>
        </section>
      )}
    </div>
  );
}
