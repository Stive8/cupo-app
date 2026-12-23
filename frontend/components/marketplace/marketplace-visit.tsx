'use client';

import type { ReactNode } from 'react';
import { rememberVisit } from '@/lib/visit';

/** Un negocio en la portada: si lo tocan, la reserva dice que llegó por ahí. */
export function MarketplaceVisit({
  businessId,
  children,
}: {
  businessId: string;
  children: ReactNode;
}) {
  return <article onClickCapture={() => rememberVisit(businessId)}>{children}</article>;
}
