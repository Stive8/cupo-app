import { formatCents, formatMoment, formatTime } from '@/lib/format';
import type { BookingView } from '@/lib/types/api';

interface BookingLook {
  label: string;
  /** En la agenda, donde debe saltar a la vista. */
  strong: string;
  /** En listas y dentro de la hoja. */
  soft: string;
}

const UNPAID = 'bg-notice text-notice-foreground';
const GRAY = 'bg-closed text-muted-foreground';
const PAID = 'bg-on-primary-muted text-foreground';

export function bookingLook(booking: BookingView): BookingLook {
  if (booking.awaitsAnswer) return { label: 'Por confirmar', strong: UNPAID, soft: UNPAID };
  if (booking.status === 'pending') return { label: 'Sin pagar', strong: UNPAID, soft: UNPAID };
  if (booking.noShow) return { label: 'No llegó', strong: GRAY, soft: GRAY };
  if (booking.balanceCents > 0) {
    return {
      label: `Debe ${formatCents(booking.balanceCents)}`,
      strong: 'bg-primary text-primary-foreground',
      soft: 'bg-accent text-accent-foreground',
    };
  }
  return { label: 'Pagó todo', strong: PAID, soft: PAID };
}

export function describeBooking(booking: BookingView): string {
  const paid = formatCents(booking.paidCents);
  const balance = formatCents(booking.balanceCents);
  if (booking.awaitsAnswer) {
    const deposit = `el anticipo de ${formatCents(booking.depositCents)}`;
    if (booking.status === 'cancelled') {
      return `No respondiste a tiempo y la hora quedó libre. Si te llegó ${deposit}, dilo: la reserva se recupera si nadie más la tomó; si no, te toca devolverlo.`;
    }
    const limit = booking.expiresAt
      ? ` Si no respondes antes del ${formatMoment(booking.expiresAt)}, la hora queda libre.`
      : '';
    return `Espera ${deposit} y el comprobante. Cuando lo veas en tu cuenta, confírmalo aquí.${limit}`;
  }
  if (booking.status === 'pending') {
    return `Esperando pago. Si no paga antes de las ${formatTime(booking.expiresAt!)}, el turno queda libre.`;
  }
  if (booking.noShow) return 'No llegó. Quedó anotado en su historial.';
  if (booking.creditCents > 0) {
    return `Pagó ${paid}, más de lo que vale. Devuélvele ${formatCents(booking.creditCents)}.`;
  }
  if (booking.balanceCents === 0) return 'Pagó todo';
  return booking.paidCents
    ? `Pagó ${paid}. Debe ${balance}.`
    : `Debe ${balance}. No ha pagado nada.`;
}
