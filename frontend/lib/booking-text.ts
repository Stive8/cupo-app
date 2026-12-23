import { courtKind } from './courts';
import { dayKey, formatCents, formatDay, formatTimeRange } from './format';
import type { BookingView, OwnBooking } from './types/api';

export function bookingTitle(booking: OwnBooking): string {
  switch (booking.status) {
    case 'pending':
      return booking.isDirect ? 'Falta confirmar tu pago' : 'Falta pagar el anticipo';
    case 'confirmed':
      return 'Tu reserva está lista';
    case 'completed':
      return 'Reserva terminada';
    case 'cancelled':
      return 'Reserva cancelada';
  }
}

/**
 * Si todavía viene. Mira la hora además del estado: con el backend dormido, una
 * reserva que ya pasó o venció puede seguir sin cerrarse.
 */
export function isUpcoming({ status, endTime, expiresAt }: OwnBooking): boolean {
  const now = Date.now();
  if (status === 'pending' && expiresAt) return Date.parse(expiresAt) > now;
  return (status === 'pending' || status === 'confirmed') && Date.parse(endTime) > now;
}

/**
 * El anticipo se pagó por la app, que en modo de pruebas no cobra. Lo que pagó en
 * efectivo o directo al negocio sí es de verdad.
 */
export const hasAppDeposit = ({
  depositCents,
  isDirect,
  paidCents,
  refundCents,
  refundedCents,
}: OwnBooking): boolean =>
  depositCents > 0 && !isDirect && paidCents + refundCents + refundedCents > 0;

/** En pruebas, un anticipo que nadie cobró tampoco se devuelve; lo pagado en el sitio, sí. */
export const withoutRehearsal = (booking: OwnBooking): OwnBooking => {
  if (!hasAppDeposit(booking)) return booking;
  const { depositCents, refundCents, refundedCents } = booking;
  return {
    ...booking,
    paidCents: 0,
    refundCents: Math.max(0, refundCents - depositCents),
    refundedCents: refundCents > 0 ? refundedCents : Math.max(0, refundedCents - depositCents),
  };
};

/** Por qué se canceló y qué pasó con la plata. */
export function cancelledNote(booking: OwnBooking): string {
  const { refundCents, refundedCents, paidCents } = booking;
  const paidSomething = refundCents + refundedCents + paidCents > 0;
  if (booking.awaitsAnswer) {
    return `El negocio no confirmó tu pago a tiempo y la hora quedó libre. Si no pagaste, no debes nada. Si pagaste, mándale el comprobante: si la hora sigue libre, la recuperas; si no, debe devolverte ${formatCents(booking.depositCents)}.`;
  }
  const reason = {
    customer: 'La cancelaste.',
    business: 'La canceló el negocio.',
    expired: paidSomething
      ? 'Tu pago llegó después del plazo, cuando la hora ya no estaba disponible.'
      : 'Venció porque no recibimos el pago a tiempo. La hora quedó libre.',
    payment_rejected: paidSomething
      ? 'Un pago fue rechazado y, cuando entró el otro, la hora ya no estaba disponible.'
      : booking.isDirect
        ? 'El negocio dice que no le llegó tu pago, y la reserva quedó cancelada. Si sí pagaste, escríbele y muéstrale el comprobante.'
        : 'El pago fue rechazado y la hora quedó libre. No se te cobró nada.',
  }[booking.cancellationReason ?? 'customer'];
  return [
    reason,
    paidCents > 0 &&
      `El negocio se quedó con el anticipo de ${formatCents(paidCents)}, porque faltaba menos de un día.`,
    refundCents > 0 && `El negocio debe devolverte ${formatCents(refundCents)}.`,
    refundedCents > 0 && `El negocio ya te devolvió ${formatCents(refundedCents)}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Aviso cuando la hora es de madrugada, para que nadie llegue una noche tarde. */
export function lateNightNote(day: string, startTime: string): string | null {
  const date = dayKey(startTime);
  if (date === day) return null;
  const weekday = (each: string) => formatDay(each).split(' ')[0].toLowerCase();
  return `Es la noche del ${weekday(day)}, pasada la medianoche.`;
}

/** Un chat de WhatsApp con el mensaje ya escrito. */
export const whatsappUrl = (phone: string, text?: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}${text ? `?${new URLSearchParams({ text })}` : ''}`;

const whichOne = (booking: OwnBooking) =>
  `mi reserva del ${fullDay(booking).toLowerCase()}, ${formatTimeRange(booking)}, a nombre de ${booking.customer.fullName}.`;

/** Para escribirle al negocio, diciendo de qué reserva se trata; null si no dejó celular. */
export const contactUrl = (booking: OwnBooking) =>
  booking.businessPhone &&
  whatsappUrl(booking.businessPhone, `Hola. Te escribo por ${whichOne(booking)}`);

/** Para mandarle el comprobante. La foto la adjunta quien reservó, en el chat. */
export const receiptUrl = (booking: OwnBooking) =>
  booking.businessPhone &&
  whatsappUrl(
    booking.businessPhone,
    `Hola. Te mando el comprobante del anticipo de ${formatCents(booking.depositCents)} para ${whichOne(booking)}`,
  );

/** Lo que le escribe el negocio a quien reservó cuando le llega el anticipo. */
export const approvedText = (booking: BookingView) =>
  `Hola, ${booking.customer.fullName}. Me llegó tu anticipo de ${formatCents(booking.depositCents)} y tu reserva del ${fullDay(booking).toLowerCase()}, ${formatTimeRange(booking)}, en ${booking.businessName}, quedó aprobada.`;

/** Lo que le escribe el negocio antes de la reserva. La hora ya termina en punto: "8 p. m.". */
export const reminderText = (booking: BookingView) =>
  `Hola, ${booking.customer.fullName}. Te recuerdo tu reserva en ${booking.businessName}: ${bookedName(booking)}, ${fullDay(booking).toLowerCase()}, ${formatTimeRange(booking)} Si no puedes venir, avísame por aquí.`;

export const placeOf = (booking: OwnBooking) =>
  `${booking.businessAddress}, ${booking.businessCity}`;

/** "Corte con Andrés", o el nombre de la cancha. */
export const bookedName = ({
  serviceName,
  staffName,
}: Pick<BookingView, 'serviceName' | 'staffName'>) =>
  staffName ? `${serviceName} con ${staffName}` : serviceName;

export const whatOf = (booking: OwnBooking) =>
  booking.staffName
    ? bookedName(booking)
    : `${courtKind(booking.serviceKind).label}, ${booking.serviceName}`;

export const mapUrl = (booking: OwnBooking) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({
    api: '1',
    query: `${booking.businessName}, ${placeOf(booking)}, Colombia`,
  })}`;

/** Siempre con el mes y sin "hoy": lo que se comparte se puede leer otro día. */
export const fullDay = (booking: BookingView) => formatDay(dayKey(booking.startTime), '');

/** Para otras personas va la cita, nunca el enlace privado: con él cualquiera podría cancelar. */
export const shareText = (booking: OwnBooking) =>
  [
    `Reserva confirmada en ${booking.businessName}`,
    `${fullDay(booking)}, ${formatTimeRange(booking)}`,
    whatOf(booking),
    placeOf(booking),
    `Cómo llegar: ${mapUrl(booking)}`,
  ].join('\n');
