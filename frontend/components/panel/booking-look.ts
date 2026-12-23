import { formatCents, formatTime } from '@/lib/format';
import type { BookingView } from '@/lib/types/api';

interface BookingLook {
  label: string;
  /** En la agenda, donde debe saltar a la vista. */
  strong: string;
  /** En listas y dentro de la hoja. */
  soft: string;
}

const AMBER = 'bg-[#FFE3B3] text-[#5A3300]';
const GRAY = 'bg-[#E6EAE7] text-[#46534B]';
const PAID = 'bg-[#D3E9DB] text-[#12402A]';

export function bookingLook(booking: BookingView): BookingLook {
  if (booking.status === 'pending') return { label: 'Sin pagar', strong: AMBER, soft: AMBER };
  if (booking.noShow) return { label: 'No llegó', strong: GRAY, soft: GRAY };
  if (booking.balanceCents > 0) {
    return {
      label: `Debe ${formatCents(booking.balanceCents)}`,
      strong: 'bg-primary text-primary-foreground',
      soft: 'bg-[#E2F0E7] text-[#154C31]',
    };
  }
  return { label: 'Pagó todo', strong: PAID, soft: PAID };
}

export function describeBooking(booking: BookingView): string {
  const paid = formatCents(booking.paidCents);
  const balance = formatCents(booking.balanceCents);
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
