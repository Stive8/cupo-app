import { ShieldCheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Reservanza comprobó que el negocio existe. */
export function Reviewed({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[15px] font-semibold whitespace-nowrap text-primary',
        className,
      )}
    >
      <ShieldCheckIcon className="size-4.5" aria-hidden="true" />
      Negocio revisado
    </span>
  );
}
