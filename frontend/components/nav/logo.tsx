import type { ComponentProps } from 'react';
import Link from 'next/link';
import { BLOCK, CHECK, LOGO_BOX, WORD } from '@/lib/logo';

/** El bloque ámbar es una hora libre, y el chulo la deja apartada. */
export function LogoImage(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox={LOGO_BOX} overflow="visible" role="img" aria-label="Reservanza" {...props}>
      <path {...CHECK} stroke="currentColor" />
      <rect {...BLOCK} className="fill-cupo" />
      <path {...WORD} fill="currentColor" />
    </svg>
  );
}

/** Toma el color del texto donde se ponga. */
export function Logo({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 shrink-0 items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-current/50"
    >
      <LogoImage className="h-6.5 w-auto max-[359px]:h-5" />
    </Link>
  );
}
