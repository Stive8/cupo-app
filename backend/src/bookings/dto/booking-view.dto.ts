import { Booking } from '../entities/booking.entity';
import { BusinessVertical } from '../../businesses/entities/business.entity';
import { PaymentStatus } from '../../payments/entities/payment.entity';

/** Reserva con lo que muestran las pantallas de cliente y negocio. */
export interface BookingView {
  id: string;
  userId: string | null;
  /** La apartó el negocio a mano. */
  byBusiness: boolean;
  businessId: string;
  serviceId: string;
  staffMemberId: string | null;
  status: Booking['status'];
  cancellationReason: Booking['cancellationReason'];
  totalCents: number;
  depositCents: number;
  /** Lo que ya entró, por la app o cobrado en el sitio. */
  paidCents: number;
  /** De lo que ya entró, lo que pagó por la app: el anticipo. */
  appPaidCents: number;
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
  startTime: Date;
  endTime: Date;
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
  /** Lo que le devuelven si cancela ahora. */
  cancelRefundCents: number;
  /** El anticipo que pierde si cancela ahora. */
  cancelKeptCents: number;
}

/** Lo que le falta por hacer al negocio. */
export interface BusinessTasks {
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

export interface MoveOption {
  serviceId: string;
  serviceName: string;
  staffMemberId: string | null;
  staffName: string | null;
  startTime: Date;
  endTime: Date;
  totalCents: number;
}
