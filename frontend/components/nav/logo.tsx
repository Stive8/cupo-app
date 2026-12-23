import type { ComponentProps } from 'react';
import Link from 'next/link';

/** A la C le queda un espacio, y el punto es el cupo que lo llena. */
export function Mark(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path
        d="M12 1a11 11 0 1 0 9.5 16.5l-5.2-3A5 5 0 1 1 16.3 9.5l5.2-3A11 11 0 0 0 12 1Z"
        fill="currentColor"
      />
      <circle cx="19.5" cy="12" r="3.2" className="fill-(--hueco,#fff)" />
    </svg>
  );
}

/** Toma el color del texto donde se ponga. */
export function Logo({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="letrero inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg text-[32px] leading-none outline-none focus-visible:ring-3 focus-visible:ring-current/50"
    >
      <Mark className="size-7" />
      Cupo
    </Link>
  );
}
