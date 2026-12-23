import { BadgeCheckIcon } from 'lucide-react';
import { Storefront } from '@/components/storefront';
import { summarizeHours } from '@/components/wizard/summary';
import type { Business, Service } from '@/lib/types/api';

export function Place({ business, services }: { business: Business; services: Service[] }) {
  return (
    <>
      <Storefront business={business} services={services} className="h-44 sm:h-56" />
      <p className="mt-2.5 text-muted-foreground">
        {business.address}, {business.city}
      </p>
      {business.reviewedAt && (
        <p className="mt-1 flex items-center gap-1.5 font-semibold">
          <BadgeCheckIcon className="size-5 text-primary" aria-hidden="true" />
          Negocio revisado por Cupo
        </p>
      )}
    </>
  );
}

export function About({ business }: { business: Business }) {
  return (
    <section className="mt-8 border-t pt-5">
      {business.description && <p className="mb-3">{business.description}</p>}
      <p className="text-muted-foreground">{summarizeHours(business)}</p>
    </section>
  );
}
