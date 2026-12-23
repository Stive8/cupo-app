'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { publicRequest } from '@/lib/server/action';
import { rememberHeld } from '@/lib/server/held-booking';

export interface NewBooking {
  serviceIds: string[];
  startTime: string;
  turns: number;
  /** Lo que la pantalla dice que vale. */
  totalCents: number;
  customerName: string;
  customerPhone: string;
}

/** Aparta la hora y sigue al pago. Solo vuelve si hubo un error. */
export async function createBooking(booking: NewBooking) {
  const result = await publicRequest<{ link: string }>('POST', '/bookings', booking);
  if (result.ok) {
    await rememberHeld(result.data.link);
    redirect(`/r/${result.data.link}/pagar`);
  }
  // Pudo cambiar el precio u ocuparse la hora: que la pantalla lo muestre.
  refresh();
  return result;
}
