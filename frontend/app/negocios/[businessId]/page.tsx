import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StepHeader } from '@/components/booking/step-header';
import { TurnPicker } from '@/components/booking/turn-picker';
import { CourtImage, photoUrl } from '@/components/court-image';
import { summarizeHours } from '@/components/wizard/summary';
import { groupCourts, type CourtGroup } from '@/lib/courts';
import { dayKey, formatCents, formatDuration, formatMinute, isDay, plural } from '@/lib/format';
import { ApiError, apiFetch } from '@/lib/server/api';
import { listCourts } from '@/lib/server/businesses';
import { MAX_TURNS, type FreeByCourt } from '@/lib/turns';
import type { Business, Service } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Reserva una cancha | Cupo' };

interface Search {
  /** Una cancha cualquiera del tipo elegido. */
  tipo?: string;
  dia?: string;
  turnos?: string;
  cancha?: string;
  inicio?: string;
}

export default async function BusinessPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<Search>;
}) {
  const { businessId } = await params;
  const search = await searchParams;

  let business: Business;
  try {
    business = await apiFetch<Business>(`/businesses/${businessId}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
  const groups = groupCourts(await listCourts(businessId));
  const chosen = groups.find(({ courts }) => courts.some(({ id }) => id === search.tipo));
  // Si solo hay un tipo de cancha, no hay nada que preguntar.
  const group = chosen ?? (groups.length === 1 ? groups[0] : null);

  if (!group) return <WhatStep business={business} groups={groups} />;
  return <WhenStep business={business} group={group} only={groups.length === 1} search={search} />;
}

function Place({ business, courts }: { business: Business; courts: Service[] }) {
  return (
    <>
      <p className="font-heading text-2xl font-semibold tracking-tight">{business.name}</p>
      <p className="text-muted-foreground">
        {business.address}, {business.city}
      </p>
      <div className="mt-4 flex h-36 gap-2 overflow-hidden rounded-2xl sm:h-52">
        {[...courts]
          .sort((a, b) => Number(!!b.photoUpdatedAt) - Number(!!a.photoUpdatedAt))
          .slice(0, 3)
          .map((court) => (
            <CourtImage
              key={court.id}
              kind={court.kind}
              photo={photoUrl(court)}
              alt={court.name}
              className="flex-1"
            />
          ))}
      </div>
    </>
  );
}

function About({ business }: { business: Business }) {
  return (
    <section className="mt-8 border-t pt-5">
      {business.description && <p className="mb-3">{business.description}</p>}
      <p className="text-muted-foreground">{summarizeHours(business.openingHours)}</p>
    </section>
  );
}

function WhatStep({ business, groups }: { business: Business; groups: CourtGroup[] }) {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-3 pb-10">
      <StepHeader back="/">{groups.length > 0 && 'Paso 1 de 3'}</StepHeader>
      <Place business={business} courts={groups.flatMap(({ courts }) => courts)} />
      <h1 className="mt-7 mb-4 font-heading text-3xl font-semibold tracking-tight">
        {groups.length > 0 ? '¿A qué van a jugar?' : 'Todavía no hay canchas para reservar'}
      </h1>
      <div className="flex flex-col gap-3">
        {groups.map((group) => (
          <Link
            key={group.id}
            href={`/negocios/${business.id}?tipo=${group.id}`}
            className="flex items-center justify-between gap-4 rounded-[14px] border border-[#C9D2CB] p-4 outline-none hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <span>
              <strong className="block text-lg">{group.label}</strong>
              <span className="text-muted-foreground">
                {plural(group.courts.length, 'cancha', 'canchas')}
              </span>
            </span>
            <span className="text-right">
              <strong className="block">
                {formatCents(group.priceCents)}{' '}
                <span className="font-normal text-muted-foreground">
                  por {formatDuration(group.durationMinutes)}
                </span>
              </strong>
              {business.nightStartsAt !== null && group.nightPriceCents && (
                <span className="text-[15px] text-muted-foreground">
                  {formatCents(group.nightPriceCents)} desde las{' '}
                  {formatMinute(business.nightStartsAt)}
                </span>
              )}
            </span>
          </Link>
        ))}
      </div>
      <About business={business} />
    </div>
  );
}

async function WhenStep({
  business,
  group,
  only,
  search,
}: {
  business: Business;
  group: CourtGroup;
  only: boolean;
  search: Search;
}) {
  const today = dayKey(new Date());
  const start = Number.isNaN(Date.parse(search.inicio ?? '')) ? null : search.inicio!;
  const asked = start ? dayKey(start) : search.dia;
  const day = isDay(asked) && asked >= today ? asked : today;
  const turns = Number(search.turnos);
  const free = await apiFetch<FreeByCourt>(`/agenda/${business.id}/free`, {
    query: { from: day, days: '1' },
  });

  return (
    <div className="mx-auto max-w-2xl px-5 pt-3">
      <StepHeader back={only ? '/' : `/negocios/${business.id}`}>
        {only ? 'Paso 1 de 2' : 'Paso 2 de 3'}
      </StepHeader>
      {only ? (
        <Place business={business} courts={group.courts} />
      ) : (
        <p className="text-muted-foreground">
          {business.name}. {group.label}
        </p>
      )}
      <h1 className={`mb-4 font-heading text-3xl font-semibold tracking-tight ${only ? 'mt-7' : ''}`}>
        ¿Cuándo?
      </h1>
      <TurnPicker
        businessId={business.id}
        group={group}
        day={day}
        today={today}
        free={free}
        initial={{
          turns: turns >= 1 && turns <= MAX_TURNS ? Math.floor(turns) : 1,
          courtId: group.courts.some(({ id }) => id === search.cancha) ? search.cancha! : null,
          startTime: start,
        }}
      />
      {only && <About business={business} />}
      <div className="h-8" />
    </div>
  );
}
