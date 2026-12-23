import { cn } from '@/lib/utils';
import { staffColor } from '@/lib/verticals';

/** Inicial de quien atiende. El color sale de su puesto en la lista del negocio. */
export function StaffAvatar({
  name,
  position,
  className,
}: {
  name: string;
  position: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-full text-[17px] font-bold text-white uppercase',
        className,
      )}
      style={{ background: staffColor(position) }}
    >
      {[...name][0]}
    </span>
  );
}
