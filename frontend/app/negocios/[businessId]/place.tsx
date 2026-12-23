import type { ReactNode } from 'react';
import { StepHeader, type BookingStep } from '@/components/booking/step-header';
import { CourtStrip, photoUrl } from '@/components/court-image';
import { Reviewed } from '@/components/reviewed';
import { Step } from '@/components/step';
import { summarizeHours } from '@/components/wizard/summary';
import { byName } from '@/lib/courts';
import type { Business, Service } from '@/lib/types/api';

/** Una pantalla del negocio: quién es arriba, sus fotos si las tiene, y lo que se pregunta. */
export function BusinessStep({
  name,
  business,
  back,
  steps,
  photosOf = [],
  children,
}: {
  /** Distinto en cada pantalla, para que se note el paso de una a otra. */
  name: string;
  business: Business;
  back: string;
  steps: BookingStep[];
  photosOf?: Service[];
  children: ReactNode;
}) {
  const photos = photosOf.filter(({ photoUpdatedAt }) => photoUpdatedAt).sort(byName);
  return (
    <>
      <StepHeader
        back={back}
        title={business.name}
        detail={`${business.address}, ${business.city}`}
        steps={steps}
      >
        {business.reviewedAt && <Reviewed className="mt-1.5 text-white" />}
      </StepHeader>
      <Step key={name}>
        <div className="mx-auto max-w-2xl px-5 pt-6">
          {photos.length > 0 && (
            <CourtStrip
              courts={photos.map((court) => ({ ...court, photo: photoUrl(court) }))}
              className="mb-6 h-44 rounded-tarjeta sm:h-56"
            />
          )}
          {children}
        </div>
      </Step>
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
