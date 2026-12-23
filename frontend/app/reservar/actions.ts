'use server';

import { redirect } from 'next/navigation';
import { publicRequest } from '@/lib/server/action';

export interface NewBooking {
  serviceIds: string[];
  startTime: string;
  turns: number;
  customerName: string;
  customerPhone: string;
}

/** Aparta la hora y sigue al pago. Solo vuelve si hubo un error. */
export async function createBooking(booking: NewBooking) {
  const result = await publicRequest<{ link: string }>('POST', '/bookings', booking);
  if (result.ok) redirect(`/r/${result.data.link}/pagar`);
  return result;
}
