export type UserRole = 'customer' | 'business_owner' | 'admin';

export type BusinessVertical = 'sports_field' | 'barbershop' | 'beauty_center' | 'professional';
export type BusinessStatus = 'pending' | 'active' | 'suspended';
export type SlotStatus = 'available' | 'booked' | 'blocked';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';
export type PaymentStatus = 'pending' | 'approved' | 'rejected' | 'refund_pending' | 'refunded';
export type CancellationReason = 'customer' | 'business' | 'expired' | 'payment_rejected';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  createdAt: string;
  deletedAt: string | null;
}

export interface LoginResult {
  accessToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
  };
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  vertical: BusinessVertical;
  description: string | null;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  metadata: Record<string, unknown> | null;
  status: BusinessStatus;
  depositPercentage: number;
  createdAt: string;
  deletedAt: string | null;
}

export interface Service {
  id: string;
  businessId: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  currency: string;
  isActive: boolean;
  deletedAt: string | null;
}

export interface BusinessWithServices extends Business {
  services: Service[];
}

export interface AvailabilitySlot {
  id: string;
  businessId: string;
  serviceId: string;
  staffMemberId: string | null;
  startTime: string;
  endTime: string;
  status: SlotStatus;
  capacity: number;
  bookedCount: number;
}

export interface Booking {
  id: string;
  userId: string;
  businessId: string;
  slotId: string;
  serviceId: string;
  status: BookingStatus;
  totalCents: number;
  depositCents: number;
  notes: string | null;
  createdAt: string;
  cancelledAt: string | null;
}

export interface BookingView extends Booking {
  cancellationReason: CancellationReason | null;
  expiresAt: string | null;
  startTime: string;
  endTime: string;
  serviceName: string;
  businessName: string;
  businessCity: string;
  businessAddress: string;
  paymentStatus: PaymentStatus | null;
  /** Solo llega en las consultas del dueño del negocio. */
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

export interface Payment {
  id: string;
  bookingId: string;
  provider: string;
  reference: string;
  providerReference: string | null;
  amountCents: number;
  currency: string;
  status: PaymentStatus;
  createdAt: string;
}

export interface InitiatePaymentResult {
  paymentId: string;
  reference: string;
  amountCents: number;
  currency: string;
  publicKey: string | null;
  integritySignature: string;
  /** El backend permite aprobar el pago sin Wompi (modo de pruebas). */
  simulated: boolean;
}
