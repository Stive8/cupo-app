import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StepHeader } from '@/components/booking/step-header';
import { GoLink } from '@/components/nav/going';
import { Step } from '@/components/step';
import { TurnPicker } from '@/components/booking/turn-picker';
import { groupCourts, type CourtGroup } from '@/lib/courts';
import {
  addDays,
  formatCents,
  formatDuration,
  formatMinute,
  isDay,
  plural,
} from '@/lib/format';
import { ApiError, apiFetch } from '@/lib/server/api';
import { listCourts } from '@/lib/server/businesses';
import { workdayOf } from '@/lib/schedule';
import { MAX_ADVANCE_DAYS, MAX_TURNS, type FreeByCourt } from '@/lib/turns';
import type { Business } from '@/lib/types/api';
import { hasStaff } from '@/lib/verticals';
import { Barbershop } from './barbershop';
import { About, Place } from './place';

export const metadata: Metadata = { title: 'Reserva tu hora | Cupo' };

const STEPS = [{ name: 'Qué' }, { name: 'Cuándo' }, { name: 'Datos' }];

interface Search {
  /** Una cancha cualquiera del tipo elegido, o el servicio de la barbería. */
  tipo?: string;
  dia?: string;
  turnos?: string;
  cancha?: string;
  /** Con quién, en una barbería. */
  con?: string;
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
  const services = await listCourts(businessId);
  const when = readWhen(business, search);
  if (hasStaff(business)) {
    return <Barbershop business={business} services={services} search={search} {...when} />;
  }
  const groups = groupCourts(services);
  const chosen = groups.find(({ courts }) => courts.some(({ id }) => id === search.tipo));
  // Si solo hay un tipo de cancha, no hay nada que preguntar.
  const group = chosen ?? (groups.length === 1 ? groups[0] : null);

  if (!group) return <WhatStep business={business} groups={groups} />;
  return (
    <WhenStep
      business={business}
      group={group}
      only={groups.length === 1}
      search={search}
      {...when}
    />
  );
}

/** El día y la hora que trae el enlace, si todavía se pueden reservar. */
function readWhen(business: Business, { inicio, dia }: Search) {
  const today = workdayOf(business, new Date());
  const startTime = Number.isNaN(Date.parse(inicio ?? '')) ? null : inicio!;
  const asked = startTime ? workdayOf(business, startTime) : dia;
  const isOpen = isDay(asked) && asked >= today && asked <= addDays(today, MAX_ADVANCE_DAYS);
  return { today, day: isOpen ? asked : today, startTime };
}

function WhatStep({ business, groups }: { business: Business; groups: CourtGroup[] }) {
  return (
    <Step key="que">
      <div className="mx-auto max-w-2xl px-5 pt-3 pb-10">
        <StepHeader back="/" steps={groups.length > 0 ? STEPS : []} />
        <Place business={business} services={groups.flatMap(({ courts }) => courts)} />
        <h1 className="mt-7 mb-4 letrero-1">
          {groups.length > 0 ? '¿A qué van a jugar?' : 'Todavía no hay canchas para reservar'}
        </h1>
        <div className="flex flex-col gap-3">
          {groups.map((group) => (
            <GoLink
              key={group.id}
              href={`/negocios/${business.id}?tipo=${group.id}`}
              way="seguir"
              className="flex items-center justify-between gap-4 rounded-[14px] border border-line p-4 transition-[border-color,background-color,scale] duration-150 outline-none hover:border-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.98]"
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
                  <span className="block text-[15px] text-muted-foreground">
                    {formatCents(group.nightPriceCents)} desde las{' '}
                    {formatMinute(business.nightStartsAt)}
                  </span>
                )}
                {group.weekendPriceCents && (
                  <span className="block text-[15px] text-muted-foreground">
                    {formatCents(group.weekendPriceCents)} fines de semana y festivos
                  </span>
                )}
              </span>
            </GoLink>
          ))}
        </div>
        <About business={business} />
      </div>
    </Step>
  );
}

async function WhenStep({
  business,
  group,
  only,
  search,
  today,
  day,
  startTime,
}: {
  business: Business;
  group: CourtGroup;
  only: boolean;
  search: Search;
  today: string;
  day: string;
  startTime: string | null;
}) {
  const turns = Number(search.turnos);
  const free = await apiFetch<FreeByCourt>(`/agenda/${business.id}/free`, {
    query: { from: day, days: '1' },
  });

  return (
    <Step key="cuando">
      <div className="mx-auto max-w-2xl px-5 pt-3">
        <StepHeader
          back={only ? '/' : `/negocios/${business.id}`}
          steps={
            only
              ? STEPS.slice(1)
              : [
                  { ...STEPS[0], chosen: group.label, href: `/negocios/${business.id}` },
                  ...STEPS.slice(1),
                ]
          }
        />
        {only ? (
          <Place business={business} services={group.courts} />
        ) : (
          <p className="text-muted-foreground">
            {business.name}, {business.address}
          </p>
        )}
        <h1 className={`mb-4 letrero-1 ${only ? 'mt-7' : ''}`}>¿Cuándo?</h1>
        <TurnPicker
          businessId={business.id}
          group={group}
          day={day}
          today={today}
          free={free}
          initial={{
            turns: turns >= 1 && turns <= MAX_TURNS ? Math.floor(turns) : 1,
            courtId: group.courts.some(({ id }) => id === search.cancha) ? search.cancha! : null,
            startTime,
          }}
        />
        {only && <About business={business} />}
        <div className="h-8" />
      </div>
    </Step>
  );
}
