'use server';

import { refresh } from 'next/cache';
import { rememberGuideHidden } from '@/lib/server/guides';
import { forgetBooking } from '@/lib/server/last-booking';

export async function hideBookingGuide() {
  await rememberGuideHidden('reservar');
  refresh();
}

export async function hideBusinessGuide() {
  await rememberGuideHidden('negocio');
  refresh();
}

/** Para celulares prestados: la portada deja de mostrar la última reserva. */
export async function forgetLastBooking() {
  await forgetBooking();
  refresh();
}
