import { CheckIcon, ChevronLeftIcon } from 'lucide-react';
import { GoLink } from '@/components/nav/going';

export interface BookingStep {
  name: string;
  /** Lo que ya eligió, y dónde se cambia. */
  chosen?: string;
  href?: string;
}

const BOX =
  'flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-md px-2 text-[15px]';

/**
 * Arriba de cada pantalla: volver y, si es parte de la reserva, los pasos. Los hechos
 * muestran lo elegido y sirven para cambiarlo.
 */
export function StepHeader({
  back,
  steps = [],
}: {
  back: string;
  /** Va en el primero que no tiene nada elegido. */
  steps?: BookingStep[];
}) {
  const current = steps.findIndex(({ chosen }) => !chosen);
  return (
    <div className="mb-5 flex items-center gap-2">
      <GoLink
        href={back}
        way="volver"
        aria-label="Volver"
        className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <ChevronLeftIcon className="size-6" aria-hidden="true" />
      </GoLink>
      {steps.length > 0 && (
        <ol aria-label="Pasos de la reserva" className="flex min-w-0 flex-1 gap-1.5">
          {steps.map(({ name, chosen, href }, i) => (
            <li
              key={name}
              aria-current={i === current ? 'step' : undefined}
              className="flex min-w-0 flex-1"
            >
              {chosen && href ? (
                <GoLink
                  href={href}
                  way="volver"
                  aria-label={`${name}: ${chosen}. Cambiar`}
                  className={`${BOX} bg-primary font-semibold text-primary-foreground outline-none hover:bg-primary-hover focus-visible:ring-3 focus-visible:ring-ring/40`}
                >
                  <CheckIcon
                    className="size-4 shrink-0 text-cupo max-[400px]:hidden"
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                  <span className="truncate">{chosen}</span>
                </GoLink>
              ) : (
                <span
                  className={`${BOX} ${
                    i === current
                      ? 'bg-cupo font-semibold'
                      : 'border border-dashed border-input text-muted-foreground'
                  }`}
                >
                  <span className="truncate">{name}</span>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
