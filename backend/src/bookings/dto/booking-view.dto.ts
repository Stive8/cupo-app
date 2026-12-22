import { Booking } from '../entities/booking.entity';
import { PaymentStatus } from '../../payments/entities/payment.entity';

/** Reserva con lo que muestran las pantallas de cliente y dueño. */
export interface BookingView {
  id: string;
  userId: string;
  businessId: string;
  slotId: string;
  serviceId: string;
  status: Booking['status'];
  cancellationReason: Booking['cancellationReason'];
  totalCents: number;
  depositCents: number;
  notes: string | null;
  createdAt: Date;
  cancelledAt: Date | null;
  /** Hasta cuándo se guarda la hora sin pago; null si ya no aplica. */
  expiresAt: Date | null;
  startTime: Date;
  endTime: Date;
  serviceName: string;
  businessName: string;
  businessCity: string;
  businessAddress: string;
  paymentStatus: PaymentStatus | null;
  /** Solo para el dueño del negocio. */
  customer?: { fullName: string; email: string; phone: string | null };
}

export interface BusinessStats {
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  today: number;
  depositCents: number;
  refundPendingCents: number;
  upcoming: BookingView[];
}
