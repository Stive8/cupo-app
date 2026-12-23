'use server';

import { redirect } from 'next/navigation';
import { refresh } from 'next/cache';
import { publicRequest } from '@/lib/server/action';
import { replaceRemembered } from '@/lib/server/last-booking';

const path = (link: string) => `/bookings/link/${encodeURIComponent(link)}`;

export async function cancelBooking(link: string, refundCents: number, keptCents: number) {
  const result = await publicRequest('POST', `${path(link)}/cancel`, {
    refundCents,
    keptCents,
  });
  // También si falló: la pantalla debe mostrar lo que cambió mientras tanto.
  refresh();
  return result;
}

/** Al corregir el celular cambia el enlace, y el anterior deja de servir. */
export async function correctPhone(link: string, customerPhone: string) {
  const result = await publicRequest<{ link: string }>('POST', `${path(link)}/phone`, {
    customerPhone,
  });
  if (result.ok) {
    await replaceRemembered(link, result.data.link);
    redirect(`/r/${result.data.link}`);
  }
  return result;
}

export async function moveBooking(link: string, serviceId: string, startTime: string) {
  const result = await publicRequest('POST', `${path(link)}/reschedule`, { serviceId, startTime });
  if (result.ok) redirect(`/r/${link}`);
  return result;
}

/** Le pagó directo al negocio: la hora se guarda hasta que el negocio responda. */
export async function reportPayment(link: string) {
  const result = await publicRequest('POST', `/payments/link/${encodeURIComponent(link)}/report`);
  if (result.ok) redirect(`/r/${link}`);
  return result;
}

export async function simulatePayment(link: string, outcome: 'approved' | 'rejected') {
  await publicRequest('POST', `/payments/link/${encodeURIComponent(link)}/simulate`, { outcome });
  // Si ya no se podía pagar, la reserva dice por qué.
  redirect(`/r/${link}`);
}
