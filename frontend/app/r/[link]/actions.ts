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

/** Al corregir el celular o el correo cambia el enlace, y el anterior deja de servir. */
async function correct(link: string, field: 'phone' | 'email', body: object) {
  const result = await publicRequest<{ link: string }>('POST', `${path(link)}/${field}`, body);
  if (result.ok) {
    await replaceRemembered(link, result.data.link);
    redirect(`/r/${result.data.link}`);
  }
  return result;
}

export async function correctPhone(link: string, customerPhone: string) {
  return correct(link, 'phone', { customerPhone });
}

export async function correctEmail(link: string, customerEmail: string) {
  return correct(link, 'email', { customerEmail });
}

export async function moveBooking(link: string, serviceId: string, startTime: string) {
  const result = await publicRequest('POST', `${path(link)}/reschedule`, { serviceId, startTime });
  if (result.ok) redirect(`/r/${link}`);
  return result;
}

export async function simulatePayment(link: string, outcome: 'approved' | 'rejected') {
  await publicRequest('POST', `/payments/link/${encodeURIComponent(link)}/simulate`, { outcome });
  // Si ya no se podía pagar, la reserva dice por qué.
  redirect(`/r/${link}`);
}
