import { createHmac, timingSafeEqual } from 'crypto';
import type { Booking } from './entities/booking.entity';

const ID_LENGTH = 22;

type Linked = Pick<Booking, 'id' | 'customerPhone' | 'customerEmail'>;

const sign = (
  { id, customerPhone, customerEmail }: Linked,
  secret: string,
): string =>
  createHmac('sha256', secret)
    .update(
      // Sin correo queda como antes: los enlaces ya enviados siguen sirviendo.
      `booking-link:${id}:${customerPhone ?? ''}${customerEmail ? `:${customerEmail}` : ''}`,
    )
    .digest()
    .subarray(0, 16)
    .toString('base64url');

/**
 * Código del enlace privado: quien lo tiene ve, cambia o cancela la reserva sin
 * entrar. No se guarda: se calcula. Lleva el celular y el correo en la firma,
 * así que al corregir uno deja de servir el enlace que le llegó a otra persona.
 */
export const bookingLink = (booking: Linked, secret: string): string =>
  Buffer.from(booking.id.replace(/-/g, ''), 'hex').toString('base64url') +
  sign(booking, secret);

/** Id de la reserva que dice el enlace; falta revisar la firma con `isBookingLink`. */
export function bookingIdOf(link: string): string | null {
  const hex = Buffer.from(link.slice(0, ID_LENGTH), 'base64url').toString(
    'hex',
  );
  if (hex.length !== 32) return null;
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

export function isBookingLink(
  link: string,
  booking: Linked,
  secret: string,
): boolean {
  const expected = Buffer.from(bookingLink(booking, secret));
  const received = Buffer.from(link);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}
