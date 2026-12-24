import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Quien tiene esta dirección maneja la reserva: que no salga en buscadores ni
// viaje a otros sitios al abrir un enlace.
export const metadata: Metadata = {
  title: 'Tu reserva | Reservanza',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function PrivateLinkLayout({ children }: { children: ReactNode }) {
  return children;
}
