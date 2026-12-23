import { formatCents, formatTime } from '@/lib/format';
import type { BookingView } from '@/lib/types/api';

interface BookingLook {
  label: string;
  /** En la agenda, donde debe saltar a la vista. */
  strong: string;
  /** En listas y dentro de la hoja. */
  soft: string;
}

const UNPAID = 'bg-[#FFD3C2] text-notice-foreground';
const GRAY = 'bg-closed text-muted-foreground';
const PAID = 'bg-[#D3E9DB] text-[#12402A]';

/** Dijo que ya pagó y falta responderle si llegó. */
export const needsAnswer = ({ status, paymentReportedAt }: BookingView) =>
  status === 'pending' && paymentReportedAt !== null;

export function bookingLook(booking: BookingView): BookingLook {
  if (needsAnswer(booking)) return { label: 'Por confirmar', strong: UNPAID, soft: UNPAID };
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
  if (needsAnswer(booking)) {
    return `Dice que ya te pagó el anticipo de ${formatCents(booking.depositCents)}. Búscalo en tu cuenta y responde.`;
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

export function whatsappUrl(phone: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}`;
}
