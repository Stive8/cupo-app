import Link from 'next/link';
import { AppointmentPicker } from '@/components/booking/appointment-picker';
import { StepHeader } from '@/components/booking/step-header';
import { formatCents, formatDuration } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import type { FreeByStaff } from '@/lib/turns';
import type { Business, Service, StaffMember } from '@/lib/types/api';
import { doesService, sortServices } from '@/lib/verticals';
import { About, Place } from './place';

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
    <div className="mx-auto max-w-2xl px-5 pt-3">
      <StepHeader back={only ? '/' : `/negocios/${business.id}`}>
        {only ? 'Paso 1 de 2' : 'Paso 2 de 3'}
      </StepHeader>
      {only ? (
        <>
          <Place business={business} />
          <p className="mt-6 text-lg font-semibold">
            {service.name}, {formatDuration(service.durationMinutes)}.{' '}
            {formatCents(service.priceCents)}
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">
          {business.name}. {service.name}
        </p>
      )}
      <h1 className="mb-4 font-heading text-3xl font-semibold tracking-tight">¿Cuándo?</h1>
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
  );
}

function WhatStep({ business, services }: { business: Business; services: Service[] }) {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-3 pb-10">
      <StepHeader back="/">{services.length > 0 && 'Paso 1 de 3'}</StepHeader>
      <Place business={business} />
      <h1 className="mt-7 mb-4 font-heading text-3xl font-semibold tracking-tight">
        {services.length > 0 ? '¿Qué te vas a hacer?' : 'Todavía no hay servicios para reservar'}
      </h1>
      <div className="flex flex-col gap-3">
        {services.map(({ id, name, durationMinutes, priceCents }) => (
          <Link
            key={id}
            href={`/negocios/${business.id}?tipo=${id}`}
            className="flex items-center justify-between gap-4 rounded-[14px] border border-[#C9D2CB] p-4 outline-none hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <span className="min-w-0">
              <strong className="block text-lg break-words">{name}</strong>
              <span className="text-muted-foreground">{formatDuration(durationMinutes)}</span>
            </span>
            <strong className="shrink-0">{formatCents(priceCents)}</strong>
          </Link>
        ))}
      </div>
      <About business={business} />
    </div>
  );
}
