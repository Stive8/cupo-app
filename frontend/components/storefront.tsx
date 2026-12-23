import { ViewTransition } from 'react';
import { CourtStrip, photoUrl } from '@/components/court-image';
import { byName, courtKind } from '@/lib/courts';
import { cn } from '@/lib/utils';
import { hasStaff } from '@/lib/verticals';
import type { Business, Service } from '@/lib/types/api';

/** Fondos de las barberías; cada una conserva siempre el suyo. */
const WALLS = ['#22344F', '#7A2E2A', '#1F5450', '#4B3A2A'];

const wallOf = (id: string) =>
  WALLS[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % WALLS.length];

/**
 * La fachada: el nombre pintado sobre su cancha o junto al poste de la barbería. Con fotos,
 * el nombre va en una tabla encima. Al abrir el negocio, la de la portada se mueve a su lugar.
 */
export function Storefront({
  business,
  services,
  className,
}: {
  business: Pick<Business, 'id' | 'name' | 'vertical'>;
  services: Service[];
  className?: string;
}) {
  const courts = [...services].sort(byName);
  const hasPhoto = courts.some(({ photoUpdatedAt }) => photoUpdatedAt);
  const isBarbershop = hasStaff(business);
  const { color, lines } = courtKind(courts[0]?.kind ?? null);
  const name = 'letrero line-clamp-3 break-words text-[40px] leading-[0.95]';

  return (
    <ViewTransition name={`fachada-${business.id}`} share="letrero" default="none">
      <div
        className={cn('relative flex items-end overflow-hidden rounded-xl', className)}
        style={{ background: isBarbershop ? wallOf(business.id) : color }}
      >
        {hasPhoto ? (
          <>
            <CourtStrip
              courts={courts.map((court) => ({ ...court, photo: photoUrl(court) }))}
              className="absolute inset-0"
            />
            <p className="letrero relative line-clamp-2 max-w-[90%] rounded-tr-lg bg-primary px-4 pt-2.5 pb-2 text-[28px] leading-none break-words text-white">
              {business.name}
            </p>
          </>
        ) : isBarbershop ? (
          <>
            <p className={cn(name, 'relative w-full py-5 pr-22 pl-5 text-white')}>
              {business.name}
            </p>
            <Pole />
          </>
        ) : (
          <>
            <svg
              viewBox="4 5 112 36"
              preserveAspectRatio="xMidYMax slice"
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[62%] w-full"
            >
              <path d={lines} fill="none" stroke="#fff" strokeWidth="1.3" opacity="0.6" />
            </svg>
            {/* Tapa las líneas si el nombre ocupa más de un renglón. */}
            <p
              className={cn(name, 'relative w-full px-5 pt-3 pb-4 text-white')}
              style={{ background: color }}
            >
              {business.name}
            </p>
          </>
        )}
      </div>
    </ViewTransition>
  );
}

// A 45°, 33,94px de franjas son 48px hacia abajo: lo que baja la animación en cada vuelta.
const STRIPES =
  'repeating-linear-gradient(-45deg, #fff 0 8.485px, #C23A2B 8.485px 16.97px, #fff 16.97px 25.455px, #2F5FA8 25.455px 33.94px)';

/** Poste de barbería colgado a la derecha. Gira al pasar por encima. */
function Pole() {
  return (
    <span aria-hidden="true" className="absolute inset-y-4 right-5 flex w-10 flex-col items-center">
      <span className="h-3.5 w-10 rounded-t-lg bg-[#D9DFE8]" />
      <span className="w-7.5 flex-1 overflow-hidden">
        <span
          className="block h-[calc(100%+48px)] group-hover:animate-[girar-poste_900ms_linear_infinite]"
          style={{ background: STRIPES }}
        />
      </span>
      <span className="h-3.5 w-10 rounded-b-lg bg-[#D9DFE8]" />
    </span>
  );
}
