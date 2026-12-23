import { AppointmentPicker } from '@/components/booking/appointment-picker';
import { GoLink } from '@/components/nav/going';
import { Step } from '@/components/step';
import { StepHeader } from '@/components/booking/step-header';
import { formatCents, formatDuration } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import type { FreeByStaff } from '@/lib/turns';
import type { Business, Service, StaffMember } from '@/lib/types/api';
import { doesService, sortServices } from '@/lib/verticals';
import { About, Place } from './place';

const STEPS = [{ name: 'Qué' }, { name: 'Cuándo' }, { name: 'Datos' }];

/** Reserva en una barbería: qué te vas a hacer y luego con quién y cuándo. */
export async function Barbershop({
  business,
  services,
  search,
  day,
  today,
  startTime,
}: {
  business: Business;
  services: Service[];
  search: { tipo?: string; con?: string };
  day: string;
  today: string;
  startTime: string | null;
}) {
  const staff = await apiFetch<StaffMember[]>(`/staff/business/${business.id}`);
  // Un servicio que nadie hace no se puede reservar.
  const offered = sortServices(services).filter(({ id }) =>
    staff.some((member) => doesService(member, id)),
  );
  const only = offered.length === 1;
  const service = offered.find(({ id }) => id === search.tipo) ?? (only ? offered[0] : null);

  if (!service) return <WhatStep business={business} services={offered} />;

  const free = await apiFetch<FreeByStaff>(`/agenda/${business.id}/free`, {
    query: { from: day, days: '1', serviceId: service.id },
  });
  const able = staff.filter((member) => doesService(member, service.id));

  return (
    <Step key="cuando">
      <div className="mx-auto max-w-2xl px-5 pt-3">
        <StepHeader
          back={only ? '/' : `/negocios/${business.id}`}
          steps={
            only
              ? STEPS.slice(1)
              : [
                  { ...STEPS[0], chosen: service.name, href: `/negocios/${business.id}` },
                  ...STEPS.slice(1),
                ]
          }
        />
        {only ? (
          <>
            <Place business={business} services={offered} />
            <p className="mt-6 text-lg font-semibold">
              {service.name}, {formatDuration(service.durationMinutes)}.{' '}
              {formatCents(service.priceCents)}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">
            {business.name}, {business.address}
          </p>
        )}
        <h1 className="mb-4 letrero-1">¿Cuándo?</h1>
        <AppointmentPicker
          key={service.id}
          businessId={business.id}
          serviceId={service.id}
          staff={able.map(({ id, name }) => ({
            id,
            name,
            position: staff.findIndex((s) => s.id === id),
          }))}
          day={day}
          today={today}
          free={free}
          initial={{
            staffId: able.some(({ id }) => id === search.con) ? search.con! : null,
            startTime,
          }}
        />
        {only && <About business={business} />}
        <div className="h-8" />
      </div>
    </Step>
  );
}

function WhatStep({ business, services }: { business: Business; services: Service[] }) {
  return (
    <Step key="que">
      <div className="mx-auto max-w-2xl px-5 pt-3 pb-10">
        <StepHeader back="/" steps={services.length > 0 ? STEPS : []} />
        <Place business={business} services={services} />
        <h1 className="mt-7 mb-4 letrero-1">
          {services.length > 0 ? '¿Qué te vas a hacer?' : 'Todavía no hay servicios para reservar'}
        </h1>
        <div className="flex flex-col gap-3">
          {services.map(({ id, name, durationMinutes, priceCents }) => (
            <GoLink
              key={id}
              href={`/negocios/${business.id}?tipo=${id}`}
              way="seguir"
              className="flex items-center justify-between gap-4 rounded-[14px] border border-line p-4 transition-[border-color,background-color,scale] duration-150 outline-none hover:border-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.98]"
            >
              <span className="min-w-0">
                <strong className="block text-lg break-words">{name}</strong>
                <span className="text-muted-foreground">{formatDuration(durationMinutes)}</span>
              </span>
              <strong className="shrink-0">{formatCents(priceCents)}</strong>
            </GoLink>
          ))}
        </div>
        <About business={business} />
      </div>
    </Step>
  );
}
