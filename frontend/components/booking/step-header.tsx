import type { ReactNode } from 'react';
import { CheckIcon, ChevronLeftIcon } from 'lucide-react';
import { GoLink } from '@/components/nav/going';

export interface BookingStep {
  name: string;
  /** Lo que ya eligió, y dónde se cambia. */
  chosen?: string;
  href?: string;
}

const BOX =
  'flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-hora px-2 text-[15px]';

/**
 * Arriba de cada pantalla, sobre el azul del sitio: volver, dónde se está y, si es parte de la
 * reserva, los pasos. Los hechos muestran lo elegido y sirven para cambiarlo.
 */
export function StepHeader({
  back,
  title,
  detail,
  steps = [],
  children,
}: {
  back: string;
  title: string;
  detail: string;
  /** Va en el primero que no tiene nada elegido. */
  steps?: BookingStep[];
  /** Algo más del negocio, debajo de su dirección. */
  children?: ReactNode;
}) {
  const current = steps.findIndex(({ chosen }) => !chosen);
  return (
    <div className="bg-primary text-white [--raya:var(--cupo)]">
      <div className="mx-auto max-w-2xl px-5 pt-1 pb-4">
        <div className="flex items-start gap-1.5">
          <GoLink
            href={back}
            way="volver"
            aria-label="Volver"
            className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full outline-none hover:bg-white/15 focus-visible:ring-3 focus-visible:ring-white/60"
          >
            <ChevronLeftIcon className="size-6" aria-hidden="true" />
          </GoLink>
          <div className="min-w-0 flex-1 pt-2">
            <p className="titulo-3 break-words">{title}</p>
            <p className="mt-0.5 text-on-primary-muted">{detail}</p>
            {children}
          </div>
        </div>
        {steps.length > 0 && (
          <ol aria-label="Pasos de la reserva" className="mt-3.5 flex gap-1.5">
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
                    className={`${BOX} bg-primary-hover font-semibold outline-none hover:bg-white/30 focus-visible:ring-3 focus-visible:ring-white/60`}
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
                        ? 'bg-cupo font-semibold text-foreground'
                        : 'border border-white/40 text-on-primary-muted'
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
    </div>
  );
}
