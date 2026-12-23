'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { publicRequest } from '@/lib/server/action';
import { rememberHeld } from '@/lib/server/held-booking';
import type { BookingStatus } from '@/lib/types/api';

export interface NewBooking {
  serviceIds: string[];
  /** Con quién; sin enviar, con cualquiera que esté libre. */
  staffMemberId?: string;
  startTime: string;
  turns: number;
  /** Lo que la pantalla dice que vale. */
  totalCents: number;
  customerName: string;
  customerPhone: string;
  /** El que llegó al celular; hace falta si no se pide anticipo. */
  code?: string;
}

/** Aparta la hora y, si pide anticipo, sigue al pago. Solo vuelve si hubo un error. */
export async function createBooking(booking: NewBooking) {
  const result = await publicRequest<{ link: string; status: BookingStatus }>(
    'POST',
    '/bookings',
    booking,
  );
  if (result.ok) {
    const { link, status } = result.data;
    if (status === 'confirmed') redirect(`/r/${link}`);
    await rememberHeld(link);
    redirect(`/r/${link}/pagar`);
  }
  // Pudo cambiar el precio u ocuparse la hora: que la pantalla lo muestre.
  refresh();
  return result;
}
