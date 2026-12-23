'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/** El panel del negocio y la invitación traen su propio encabezado. */
export function OutsidePanel({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return /^\/(panel|equipo)(\/|$)/.test(pathname) ? null : children;
}
