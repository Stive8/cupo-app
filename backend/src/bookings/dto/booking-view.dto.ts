import { Booking, BookingSource } from '../entities/booking.entity';
import {
  BookingActor,
  BookingEventDetails,
  BookingEventType,
} from '../entities/booking-event.entity';
import { BusinessVertical } from '../../businesses/entities/business.entity';
import { PaymentStatus } from '../../payments/entities/payment.entity';

/** Reserva con lo que muestran las pantallas de cliente y negocio. */
export interface BookingView {
  id: string;
  userId: string | null;
  /** La apartó el negocio a mano. */
  byBusiness: boolean;
  /** Por dónde llegó; null en las reservas viejas. */
  source: Booking['source'];
  businessId: string;
  serviceId: string;
  staffMemberId: string | null;
  /** Hora fija de cada semana a la que pertenece; null si es suelta. */
  seriesId: string | null;
  status: Booking['status'];
  cancellationReason: Booking['cancellationReason'];
  totalCents: number;
  depositCents: number;
  /** Lo que ya entró, por la app o cobrado en el sitio. */
  paidCents: number;
  /** De lo que ya entró, el anticipo: por la app o directo al negocio. */
  depositPaidCents: number;
  /** Lo que falta por cobrar; cero si no se va a cobrar. */
  balanceCents: number;
  /** Lo que pagó de más, si el negocio la pasó a una hora más barata. */
  creditCents: number;
  /** Lo que el negocio debe devolver. */
  refundCents: number;
  /** Lo que el negocio ya devolvió. */
  refundedCents: number;
  notes: string | null;
  createdAt: Date;
  cancelledAt: Date | null;
  /** Hasta cuándo se guarda la hora sin pago; null si ya no aplica. */
  expiresAt: Date | null;
  /** Cuándo dijo que ya le pagó al negocio; null si no aplica. */
  paymentReportedAt: Date | null;
  /** El negocio debe responder si le llegó, aunque la hora ya se haya perdido. */
  awaitsAnswer: boolean;
  /** El anticipo se le paga al negocio, sin pasar por la app. */
  hasDirectPayment: boolean;
  startTime: Date;
  endTime: Date;
  /** Jornada del negocio a la que pertenece: la 1 a. m. puede ser del día anterior. */
  day: string;
  /** Jornada en la que va el negocio ahora. */
  businessToday: string;
  noShow: boolean;
  serviceName: string;
  serviceKind: string | null;
  /** Quien atiende; null en canchas. */
  staffName: string | null;
  businessVertical: BusinessVertical;
  businessName: string;
  businessCity: string;
  businessAddress: string;
  /** Para que quien reservó le escriba al negocio; null si no lo ha puesto. */
  businessPhone: string | null;
  paymentStatus: PaymentStatus | null;
  customer: { fullName: string; email: string | null; phone: string | null };
}

/** Reserva vista por quien la hizo, con lo que todavía puede hacer. */
export interface OwnBookingView extends BookingView {
  /** Código del enlace privado. */
  link: string;
  /** Hasta cuándo puede cambiar la hora, o cancelar y que le devuelvan. */
  changeUntil: Date;
  canChange: boolean;
  canCancel: boolean;
  /** Puede decir que ya le pagó al negocio, también si se le pasó el plazo. */
  canReportPayment: boolean;
  /** Puede corregir el celular; si lo comprobó con un código, no. */
  canCorrectPhone: boolean;
  /** Lo que le devuelven si cancela ahora. */
  cancelRefundCents: number;
  /** El anticipo que pierde si cancela ahora. */
  cancelKeptCents: number;
}

/** Algo que le pasó a una reserva. */
export interface BookingEventView {
  id: string;
  type: BookingEventType;
  actor: BookingActor;
  /** Quién del negocio lo hizo; null si fue el cliente o el sistema. */
  actorName: string | null;
  details: BookingEventDetails;
  createdAt: Date;
}

/** Lo mismo, con la reserva de la que se trata. */
export interface ActivityView extends BookingEventView {
  booking: {
    id: string;
    customerName: string;
    serviceName: string;
    staffName: string | null;
    startTime: Date;
  };
}

/** Lo que pasó en el negocio y por dónde llegan sus reservas. */
export interface BusinessHistory {
  events: ActivityView[];
  /** Reservas de los últimos 30 días que no se cancelaron, según por dónde llegaron. */
  sources: Record<BookingSource, number>;
}

/** Lo que le falta por hacer al negocio. */
export interface BusinessTasks {
  /** Dicen que ya pagaron el anticipo, a tiempo o tarde, y falta confirmar si llegó. */
  confirm: BookingView[];
  /** Reservas que ya empezaron y no han pagado completo. */
  collect: BookingView[];
  /** Reservas canceladas cuyo dinero falta devolver. */
  refund: BookingView[];
}

export interface CustomerSummary {
  key: string;
  fullName: string;
  phone: string | null;
  bookings: number;
  noShows: number;
  next: BookingView | null;
}

/** Un cliente frecuente que dejó de venir. */
export interface LapsedCustomer {
  key: string;
  fullName: string;
  phone: string;
  /** Las veces que vino. */
  visits: number;
  last: Date;
  serviceName: string;
}

/** Cómo quedó una hora fija. */
export interface RepeatResult {
  /** Las que quedaron apartadas. */
  booked: Date[];
  /** Las que no se pudieron: la hora estaba ocupada o ese día no abre. */
  skipped: Date[];
}

export interface MoveOption {
  serviceId: string;
  serviceName: string;
  staffMemberId: string | null;
  staffName: string | null;
  startTime: Date;
  endTime: Date;
  totalCents: number;
}
