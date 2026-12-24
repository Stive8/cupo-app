import { bookedName } from './booking-text';
import { dayKey, formatCents, formatDateTime, formatDay, formatTimeRange } from './format';
import type { BookingEvent, BookingPlace, BookingSource } from './types/api';

export const SOURCES: Record<BookingSource, string> = {
  marketplace: 'Por la portada de Reservanza',
  link: 'Por el enlace del negocio',
  business: 'La anotó el negocio',
};

const placeText = (place: BookingPlace) =>
  `${bookedName(place)}, ${formatDay(dayKey(place.startTime)).toLowerCase()}, ${formatTimeRange(place)}`;

const CANCELLED = {
  customer: 'Canceló la reserva',
  business: 'Canceló la reserva',
  expired: 'Se venció porque no pagó a tiempo',
  payment_rejected: 'El pago fue rechazado y la hora quedó libre',
};

/** Qué pasó, para leerlo después de quién lo hizo. */
export function describeEvent({ type, actor, details }: BookingEvent): string {
  const { provider, reason, tooLate } = details;
  const amount = formatCents(details.amountCents ?? 0);
  switch (type) {
    case 'created':
      return actor === 'business' ? 'Anotó la reserva' : 'Reservó';
    case 'payment_reported':
      return `Dijo que pagó ${amount} directo al negocio`;
    case 'paid':
      if (provider === 'direct') return `Confirmó que le llegó el anticipo de ${amount}`;
      return tooLate
        ? `Entró un pago de ${amount} cuando la hora ya no estaba libre. Hay que devolverlo`
        : `Pagó ${amount} por la app`;
    case 'moved':
      return 'Cambió la reserva';
    case 'phone_corrected':
      return 'Corrigió su celular';
    case 'email_corrected':
      return 'Corrigió su correo';
    case 'collected':
      return `Cobró ${amount} ${provider === 'cash' ? 'en efectivo' : 'por transferencia'}`;
    case 'collect_undone':
      return `Deshizo el cobro de ${amount}`;
    case 'no_show':
      return 'Marcó que no llegó';
    case 'no_show_undone':
      return 'Quitó la marca de que no llegó';
    case 'cancelled':
      return actor === 'system' && reason === 'business'
        ? 'Se canceló porque el pago fue anulado'
        : actor === 'business' && reason === 'payment_rejected'
          ? 'Dijo que no le llegó el pago, y la reserva quedó cancelada'
          : CANCELLED[reason!];
    case 'refunded':
      return actor === 'system' ? `Se anuló el pago de ${amount}` : `Marcó que devolvió ${amount}`;
    case 'refund_undone':
      return `Quitó la marca de que devolvió ${amount}`;
  }
}

/** De dónde a dónde pasó una reserva, y si cambió el precio. */
export function describeMove({ details: { from, to } }: BookingEvent): string[] {
  if (!from || !to) return [];
  const isSamePrice = from.totalCents === to.totalCents;
  return [
    `Antes: ${placeText(from)}`,
    `Ahora: ${placeText(to)}`,
    ...(isSamePrice
      ? []
      : [`El precio pasó de ${formatCents(from.totalCents)} a ${formatCents(to.totalCents)}`]),
  ];
}

/** "Marta. Martes 22, 3 p. m."; lo que nadie hizo solo dice cuándo. */
export function whoAndWhen({ actor, actorName, createdAt }: BookingEvent): string {
  const who = { customer: 'El cliente', business: actorName ?? 'El negocio', system: null }[actor];
  return [who, formatDateTime(createdAt)].filter(Boolean).join('. ');
}
