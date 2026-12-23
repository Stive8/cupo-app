import Link from 'next/link';
import { actionClass } from '@/components/kit';
import { BusinessGrid, citiesWithCourts } from '@/components/marketplace/business-grid';
import { CitySelect } from '@/components/marketplace/city-select';
import { getSession } from '@/lib/server/session';
import { apiFetch } from '@/lib/server/api';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';

export default async function HomePage() {
  const [session, businesses, nextFree] = await Promise.all([
    getSession(),
    apiFetch<BusinessWithServices[]>('/businesses'),
    apiFetch<NextFree[]>('/agenda/next'),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-7">
      <div className="max-w-xl py-6">
        <h1 className="font-heading text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
          Reserva tu cancha en un minuto
        </h1>
        <p className="mt-4 mb-6 text-[17px] text-muted-foreground">
          Mira qué horas están libres, aparta con tu nombre y tu celular, y paga el resto al
          llegar.
        </p>
        <CitySelect cities={citiesWithCourts(businesses)} />
      </div>

      <h2 className="mt-6 mb-4 font-heading text-2xl font-semibold tracking-tight">
        Canchas para reservar
      </h2>
      <BusinessGrid businesses={businesses} nextFree={nextFree} />

      {(!session || session.role === 'customer') && (
        <section className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-accent px-6 py-6">
          <div>
            <h2 className="font-heading text-xl font-semibold">¿Tienes canchas?</h2>
            <p className="text-muted-foreground">
              Publícalas gratis y recibe reservas en tu agenda.
            </p>
          </div>
          <Link href="/register" className={actionClass('primary')}>
            Publicar mis canchas
          </Link>
        </section>
      )}
    </div>
  );
}
