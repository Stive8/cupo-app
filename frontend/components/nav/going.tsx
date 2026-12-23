'use client';

import type { ComponentProps } from 'react';
import Link, { useLinkStatus } from 'next/link';

/** Raya arriba mientras abre la página que se tocó. Las que abren rápido no la muestran. */
function Waiting() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 origin-left animate-[esperar_6s_cubic-bezier(0.1,0.7,0.2,1)_180ms_both] bg-(--raya,var(--primary))"
    />
  );
}

/** Enlace a otra pantalla: avisa que está abriendo y, si es un paso, para qué lado va. */
export function GoLink({
  way,
  children,
  ...props
}: ComponentProps<typeof Link> & { way?: 'seguir' | 'volver' }) {
  return (
    <Link transitionTypes={way && [way]} {...props}>
      {children}
      <Waiting />
    </Link>
  );
}
