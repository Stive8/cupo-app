import 'server-only';
import { cookies } from 'next/headers';
import type { OwnBooking } from '../types/api';
import { apiFetch } from './api';

export const LAST_BOOKING_COOKIE = 'cupo_ultima';
/** Se reserva hasta 90 días adelante, y después sirve para volver a reservar. */
const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

/**
 * Recuerda en este navegador la última reserva que hizo. Guarda su enlace
 * privado, así que el código de la página no puede leerla.
 */
export async function rememberBooking(link: string): Promise<void> {
  (await cookies()).set(LAST_BOOKING_COOKIE, link, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
}

/** Al corregir el celular cambia el enlace. Si no era la que recordaba, no hace nada. */
export async function replaceRemembered(link: string, next: string): Promise<void> {
  if ((await cookies()).get(LAST_BOOKING_COOKIE)?.value === link) await rememberBooking(next);
}

export async function forgetBooking(): Promise<void> {
  (await cookies()).delete(LAST_BOOKING_COOKIE);
}

/** La última reserva hecha desde este navegador, si todavía existe. */
export async function getLastBooking(): Promise<OwnBooking | null> {
  const link = (await cookies()).get(LAST_BOOKING_COOKIE)?.value;
  if (!link) return null;
  // Es solo una ayuda: si falla, la página abre igual.
  return apiFetch<OwnBooking>(`/bookings/link/${encodeURIComponent(link)}`).catch(() => null);
}

/** La reserva sin pagar que apartó desde este navegador a esa hora, si la hay. */
export async function heldAt(businessId: string, startTime: string): Promise<OwnBooking | null> {
  const booking = await getLastBooking();
  return booking?.status === 'pending' &&
    booking.businessId === businessId &&
    booking.startTime === startTime
    ? booking
    : null;
}
