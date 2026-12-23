import 'server-only';
import { cookies } from 'next/headers';
import type { OwnBooking } from '../types/api';
import { apiFetch } from './api';

const COOKIE = 'cupo_apartada';
/** Lo que se guarda una hora sin pagar. */
const HOLD_SECONDS = 15 * 60;

/** Recuerda en este navegador la hora que acaba de apartar, por si se devuelve sin pagar. */
export async function rememberHeld(link: string): Promise<void> {
  (await cookies()).set(COOKIE, link, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: HOLD_SECONDS,
  });
}

/** La reserva sin pagar que apartó desde este navegador a esa hora, si la hay. */
export async function heldAt(businessId: string, startTime: string): Promise<OwnBooking | null> {
  const link = (await cookies()).get(COOKIE)?.value;
  if (!link) return null;
  const booking = await apiFetch<OwnBooking>(`/bookings/link/${encodeURIComponent(link)}`).catch(
    () => null,
  );
  return booking?.status === 'pending' &&
    booking.businessId === businessId &&
    booking.startTime === startTime
    ? booking
    : null;
}
