import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Quien tiene esta dirección maneja la reserva: que no salga en buscadores ni
// viaje a otros sitios al abrir un enlace.
export const metadata: Metadata = {
  title: 'Tu reserva | Cupo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function PrivateLinkLayout({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-2xl px-5 pt-3 pb-10">{children}</div>;
}
