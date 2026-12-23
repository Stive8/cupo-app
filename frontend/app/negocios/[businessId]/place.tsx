import { BarberImage } from '@/components/barber-pole';
import { CourtStrip, photoUrl } from '@/components/court-image';
import { summarizeHours } from '@/components/wizard/summary';
import { hasStaff } from '@/lib/verticals';
import type { Business, Service } from '@/lib/types/api';

const BANNER = 'mt-4 h-36 rounded-2xl sm:h-52';

export function Place({ business, courts = [] }: { business: Business; courts?: Service[] }) {
  return (
    <>
      <p className="font-heading text-2xl font-semibold tracking-tight">{business.name}</p>
      <p className="text-muted-foreground">
        {business.address}, {business.city}
      </p>
      {hasStaff(business) && <BarberImage className={`${BANNER} w-full`} />}
      {courts.length > 0 && (
        <CourtStrip
          courts={courts.map((court) => ({ ...court, photo: photoUrl(court) }))}
          className={BANNER}
        />
      )}
    </>
  );
}

export function About({ business }: { business: Business }) {
  return (
    <section className="mt-8 border-t pt-5">
      {business.description && <p className="mb-3">{business.description}</p>}
      <p className="text-muted-foreground">{summarizeHours(business.openingHours)}</p>
    </section>
  );
}
