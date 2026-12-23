import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeftIcon } from 'lucide-react';

/** Arriba de cada pantalla: volver y, si es parte de la reserva, en qué paso va. */
export function StepHeader({ back, children }: { back: string; children?: ReactNode }) {
  return (
    <div className="mb-3 flex min-h-11 items-center justify-between">
      <Link
        href={back}
        className="-ml-3 inline-flex min-h-11 items-center gap-1 rounded-[10px] px-2 font-semibold outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <ChevronLeftIcon className="size-5" aria-hidden="true" />
        Volver
      </Link>
      {children && <p className="text-[15px] text-muted-foreground">{children}</p>}
    </div>
  );
}
