import type { ComponentProps } from 'react';
import Link from 'next/link';
import { BLOCK, RING, WORD } from '@/lib/logo';

/** El día es un anillo con un espacio abierto, y el bloque ámbar es el cupo que lo llena. */
export function LogoImage(props: ComponentProps<'svg'>) {
  return (
    // La "p" baja un poco del símbolo.
    <svg viewBox="0 0 237 56" overflow="visible" role="img" aria-label="Cupo" {...props}>
      <path d={RING} fill="none" stroke="currentColor" strokeWidth="13" />
      <rect {...BLOCK} className="fill-cupo" />
      <path d={WORD} transform="translate(69 -0.3) scale(0.884)" fill="currentColor" />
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
      <LogoImage className="h-6.5 w-auto" />
    </Link>
  );
}
