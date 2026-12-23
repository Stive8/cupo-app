import { formatCents } from './format';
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
