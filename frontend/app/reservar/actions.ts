'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { publicRequest } from '@/lib/server/action';
import { rememberBooking } from '@/lib/server/last-booking';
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
  /** Para los avisos y el código, si llegan al correo. */
  customerEmail?: string;
  /** El que llegó al correo o al celular; hace falta si no se pide anticipo. */
  code?: string;
  /** Si encontró el negocio en la portada o llegó directo a su página. */
  source: 'marketplace' | 'link';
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
    await rememberBooking(link);
    redirect(status === 'confirmed' ? `/r/${link}` : `/r/${link}/pagar`);
  }
  // Pudo cambiar el precio u ocuparse la hora: que la pantalla lo muestre.
  refresh();
  return result;
}
