import { courtKind } from './courts';
import { dayKey, formatCents, formatDay, formatTimeRange } from './format';
import type { OwnBooking } from './types/api';

export function bookingTitle(booking: OwnBooking): string {
  switch (booking.status) {
    case 'pending':
      return 'Falta pagar el anticipo';
    case 'confirmed':
      return 'Tu reserva está lista';
    case 'completed':
      return 'Reserva terminada';
    case 'cancelled':
      return 'Reserva cancelada';
  }
}

/** Por qué se canceló y qué pasó con la plata. */
export function cancelledNote(booking: OwnBooking): string {
  const reason = {
    customer: 'La cancelaste.',
    business: 'La canceló el negocio.',
    expired: 'Venció porque no recibimos el pago a tiempo. La hora quedó libre.',
    payment_rejected: 'El pago fue rechazado y la hora quedó libre. No se te cobró nada.',
  }[booking.cancellationReason ?? 'customer'];
  if (booking.refundCents > 0) {
    return `${reason} El negocio debe devolverte ${formatCents(booking.refundCents)}.`;
  }
  if (booking.paymentStatus === 'refunded') return `${reason} El negocio ya te devolvió el anticipo.`;
  if (booking.paidCents > 0) {
    return `${reason} El negocio se quedó con el anticipo de ${formatCents(booking.paidCents)}, porque faltaba menos de un día.`;
  }
  return reason;
}

export const placeOf = (booking: OwnBooking) =>
  `${booking.businessAddress}, ${booking.businessCity}`;

export const whatOf = (booking: OwnBooking) =>
  `${courtKind(booking.serviceKind).label}, ${booking.serviceName}`;

export const mapUrl = (booking: OwnBooking) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({
    api: '1',
    query: `${booking.businessName}, ${placeOf(booking)}, Colombia`,
  })}`;

/** Siempre con el mes y sin "hoy": lo que se comparte se puede leer otro día. */
export const fullDay = (booking: OwnBooking) => formatDay(dayKey(booking.startTime), '');

/** Para otras personas va la cita, nunca el enlace privado: con él cualquiera podría cancelar. */
export const shareText = (booking: OwnBooking) =>
  [
    `Reserva confirmada en ${booking.businessName}`,
    `${fullDay(booking)}, ${formatTimeRange(booking)}`,
    whatOf(booking),
    placeOf(booking),
    `Cómo llegar: ${mapUrl(booking)}`,
  ].join('\n');
