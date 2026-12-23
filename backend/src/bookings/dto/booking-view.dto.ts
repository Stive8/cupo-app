import { Booking } from '../entities/booking.entity';
import { PaymentStatus } from '../../payments/entities/payment.entity';

/** Reserva con lo que muestran las pantallas de cliente y negocio. */
export interface BookingView {
  id: string;
  userId: string | null;
  businessId: string;
  serviceId: string;
  status: Booking['status'];
  cancellationReason: Booking['cancellationReason'];
  totalCents: number;
  depositCents: number;
  /** Lo que ya entró, por la app o cobrado en el sitio. */
  paidCents: number;
  /** Lo que falta por cobrar; cero si no se va a cobrar. */
  balanceCents: number;
  /** Lo que el negocio debe devolver. */
  refundCents: number;
  notes: string | null;
  createdAt: Date;
  cancelledAt: Date | null;
  /** Hasta cuándo se guarda la hora sin pago; null si ya no aplica. */
  expiresAt: Date | null;
  startTime: Date;
  endTime: Date;
  noShow: boolean;
  serviceName: string;
  businessName: string;
  businessCity: string;
  businessAddress: string;
  paymentStatus: PaymentStatus | null;
  /** Solo para el negocio. */
  customer?: { fullName: string; email: string | null; phone: string | null };
}

/** Lo que le falta por hacer al negocio. */
export interface BusinessTasks {
  /** Partidos que ya empezaron y no han pagado completo. */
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
  startTime: Date;
  endTime: Date;
  totalCents: number;
}
