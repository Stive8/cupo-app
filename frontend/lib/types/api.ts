export type UserRole = 'customer' | 'business_owner' | 'business_staff' | 'admin';

export type BusinessVertical = 'sports_field' | 'barbershop' | 'beauty_center' | 'professional';
export type BusinessStatus = 'pending' | 'active' | 'suspended';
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
  email: string | null;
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
    email: string | null;
    fullName: string;
    role: UserRole;
  };
}

/**
 * Horario de un día en minutos desde la medianoche; null si no abre. Más de 1440
 * es después de medianoche.
 */
export type DayHours = { open: number; close: number } | null;

export interface City {
  /** Código DANE del municipio. */
  code: string;
  name: string;
  department: string;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  vertical: BusinessVertical;
  description: string | null;
  address: string;
  /** Celular al que escriben los clientes. */
  phone: string | null;
  city: string;
  cityCode: string | null;
  /** Siete días; el 0 es domingo. */
  openingHours: DayHours[];
  /** Si los festivos tienen su propio horario; si no, abren como cualquier día. */
  hasHolidayHours: boolean;
  holidayHours: DayHours;
  /** Minuto del día desde el que se cobra precio de noche; null si no aplica. */
  nightStartsAt: number | null;
  status: BusinessStatus;
  /** Cuándo comprobó Reservanza que existe; null si nadie lo ha revisado. */
  reviewedAt: string | null;
  depositPercentage: number;
  /** El anticipo le llega directo a su cuenta, sin pasar por la app. */
  hasDirectPayment: boolean;
  createdAt: string;
}

/** A dónde le pagan el anticipo al negocio; al menos una de las dos cuentas. */
export interface DirectPayment {
  /** A nombre de quién está la cuenta. */
  holder: string;
  nequi: string | null;
  /** Llave Bre-B. */
  breb: string | null;
}

/** Negocio visto desde el panel. El encargado no es dueño: no ve las cuentas. */
export interface ManagedBusiness extends Business {
  isOwner: boolean;
  /** Null si no lo recibe directo, y para el encargado. */
  directPayment: DirectPayment | null;
  /** Hasta cuándo tiene Reservanza Premium; null en el plan gratis. */
  premiumUntil: string | null;
  /** Lo que le falta para aprobarlo, o por qué se suspendió. */
  reviewNote: string | null;
}

export type PremiumKind = 'trial' | 'paid' | 'founder' | 'courtesy';

/** El plan de un negocio, como lo ve su dueño. */
export interface PremiumStatus {
  until: string | null;
  kind: PremiumKind | null;
  /** Todavía puede activar los días de prueba. */
  canTry: boolean;
  trialDays: number;
  priceCents: number;
}

/** Un negocio en la lista de quien administra Reservanza. */
export interface AdminBusiness {
  id: string;
  name: string;
  vertical: BusinessVertical;
  address: string;
  city: string;
  status: BusinessStatus;
  /** Cuándo se comprobó que existe; null si falta. */
  reviewedAt: string | null;
  /** Lo que se le dijo al dueño si no está aprobado. */
  reviewNote: string | null;
  createdAt: string;
  ownerName: string;
  ownerEmail: string | null;
  phone: string | null;
  until: string | null;
  kind: PremiumKind | null;
  usedTrial: boolean;
}

export interface Service {
  id: string;
  businessId: string;
  name: string;
  kind: string | null;
  durationMinutes: number;
  priceCents: number;
  nightPriceCents: number | null;
  /** De sábados, domingos y festivos; null si es el mismo de siempre. */
  weekendPriceCents: number | null;
  weekendNightPriceCents: number | null;
  photoUpdatedAt: string | null;
}

export interface BusinessWithServices extends Business {
  services: Service[];
}

/** Quien atiende en un negocio con agenda por persona. */
export interface StaffMember {
  id: string;
  name: string;
  /** Null si hace todos los servicios. */
  serviceIds: string[] | null;
  /** 0 es domingo. */
  daysOff: number[];
}

export interface FreeTurn {
  startTime: string;
  endTime: string;
  priceCents: number;
}

export interface BoardTurn extends FreeTurn {
  status: 'free' | 'past' | 'closed';
}

/** Una jornada: si cierra después de medianoche, llega hasta esa hora. */
export interface DayBoard {
  day: string;
  startTime: string;
  endTime: string;
  hours: DayHours;
  /** Turnos por cancha; vacío si la agenda es de cada persona. */
  services: { service: Service; turns: BoardTurn[] }[];
  /** Una columna por persona; vacío en canchas. */
  staff: StaffDay[];
}

/** Rato de la agenda de una persona, sin contar sus citas. */
export interface StaffRange {
  startTime: string;
  endTime: string;
  status: BoardTurn['status'];
}

export interface StaffDay {
  id: string;
  name: string;
  serviceIds: string[] | null;
  /** Null si ese día descansa o el negocio no abre. */
  hours: DayHours;
  /** Ya no trabaja aquí, pero ese día tuvo citas. */
  isGone: boolean;
  ranges: StaffRange[];
}

export interface BookingView {
  id: string;
  businessId: string;
  serviceId: string;
  staffMemberId: string | null;
  /** Hora fija de cada semana a la que pertenece; null si es suelta. */
  seriesId: string | null;
  status: BookingStatus;
  totalCents: number;
  depositCents: number;
  /** La apartó el negocio a mano. */
  byBusiness: boolean;
  /** Por dónde llegó; null en las reservas viejas. */
  source: BookingSource | null;
  cancellationReason: CancellationReason | null;
  /** Lo que ya entró, por la app o cobrado en el sitio. */
  paidCents: number;
  /** Lo que falta por cobrar. */
  balanceCents: number;
  /** Lo que pagó de más, si pasó a una hora más barata. */
  creditCents: number;
  /** Lo que el negocio debe devolver. */
  refundCents: number;
  /** Lo que el negocio ya devolvió. */
  refundedCents: number;
  notes: string | null;
  /** Hasta cuándo se guarda la hora sin pago; null si ya no aplica. */
  expiresAt: string | null;
  /** El negocio debe responder si le llegó, aunque la hora ya se haya perdido. */
  awaitsAnswer: boolean;
  /** El anticipo se le paga al negocio, sin pasar por la app. */
  isDirect: boolean;
  startTime: string;
  endTime: string;
  /** Jornada del negocio: la 1 a. m. puede ser del día anterior. */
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
  /** Celular del negocio; null si no lo ha puesto. */
  businessPhone: string | null;
  paymentStatus: PaymentStatus | null;
  customer: { fullName: string; email: string | null; phone: string | null };
}

export type BookingSource = 'marketplace' | 'link' | 'business';

/** Dónde y a qué hora estaba una reserva. */
export interface BookingPlace {
  startTime: string;
  endTime: string;
  serviceName: string;
  staffName: string | null;
  totalCents: number;
}

/** Algo que le pasó a una reserva. */
export interface BookingEvent {
  id: string;
  type:
    | 'created'
    | 'payment_reported'
    | 'paid'
    | 'moved'
    | 'phone_corrected'
    | 'email_corrected'
    | 'collected'
    | 'collect_undone'
    | 'no_show'
    | 'no_show_undone'
    | 'cancelled'
    | 'refunded'
    | 'refund_undone';
  actor: 'customer' | 'business' | 'system';
  /** Quién del negocio; null si fue el cliente o el sistema. */
  actorName: string | null;
  details: {
    from?: BookingPlace;
    to?: BookingPlace;
    amountCents?: number;
    provider?: 'cash' | 'transfer' | 'wompi' | 'direct';
    reason?: CancellationReason;
    tooLate?: boolean;
  };
  createdAt: string;
}

/** Lo que pasó en todo el negocio y por dónde llegan sus reservas. */
export interface BusinessHistory {
  events: (BookingEvent & {
    booking: {
      id: string;
      customerName: string;
      serviceName: string;
      staffName: string | null;
      startTime: string;
    };
  })[];
  sources: Record<BookingSource, number>;
}

/** Reserva vista por quien la hizo, con lo que todavía puede hacer. */
export interface OwnBooking extends BookingView {
  /** Código de su enlace privado. */
  link: string;
  /** Hasta cuándo puede cambiar la hora, o cancelar y que le devuelvan. */
  changeUntil: string;
  canChange: boolean;
  canCancel: boolean;
  /** Si lo comprobó con un código, el celular no se cambia. */
  canCorrectPhone: boolean;
  /** Lo mismo con el correo, si dejó uno. */
  canCorrectEmail: boolean;
  /** Lo que le devuelven si cancela ahora. */
  cancelRefundCents: number;
  /** El anticipo que pierde si cancela ahora. */
  cancelKeptCents: number;
}

/** Primeras horas libres de un negocio, para la lista. */
export interface NextFree {
  businessId: string;
  kind: string | null;
  serviceName: string;
  turns: { serviceId: string; startTime: string }[];
  /** La jornada de esas horas, desde que abre. Puede faltar si el servidor aún no se actualiza. */
  day?: DayOutline;
}

/** Una jornada hora por hora: si ya pasó, si está llena o si está libre. */
export interface DayOutline {
  startTime: string;
  hours: ('past' | 'busy' | 'free')[];
}

export interface BusinessTasks {
  /** Dicen que ya pagaron el anticipo y falta responder si llegó. */
  confirm: BookingView[];
  collect: BookingView[];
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
  visits: number;
  last: string;
  serviceName: string;
}

/** Cómo quedó una hora fija. */
export interface RepeatResult {
  booked: string[];
  /** Semanas en las que esa hora no se podía. */
  skipped: string[];
}

export interface MoveOption {
  serviceId: string;
  serviceName: string;
  staffMemberId: string | null;
  staffName: string | null;
  startTime: string;
  endTime: string;
  totalCents: number;
}

export type AccountsPeriod = 'day' | 'week' | 'month';
export type ExpenseCategory = 'rent' | 'utilities' | 'maintenance' | 'staff' | 'other';

export interface Movement {
  id: string;
  at: string;
  kind: 'cash' | 'transfer' | 'wompi' | 'direct' | 'refund' | 'expense';
  /** Lo que entra es positivo y lo que sale, negativo. */
  amountCents: number;
  customerName: string | null;
  category: ExpenseCategory | null;
}

export interface AccountsSummary {
  from: string;
  to: string;
  inCents: number;
  outCents: number;
  byProvider: { cash: number; transfer: number; wompi: number; direct: number };
  movements: Movement[];
  days: { day: string; inCents: number; outCents: number }[];
}

interface Totals {
  inCents: number;
  outCents: number;
}

/** Lo atendido en el mes por un barbero o en una cancha. */
export interface PlaceReport {
  id: string;
  name: string;
  bookings: number;
  /** Lo que valen, aunque falte cobrar alguna. */
  soldCents: number;
  /** Parte que le toca al barbero; null en canchas o si no se ha puesto. */
  sharePercentage: number | null;
  shareCents: number | null;
}

export interface MonthReport extends Totals {
  /** YYYY-MM. */
  month: string;
  /** El mes anterior; si este va por la mitad, hasta la misma altura. */
  previous: Totals & { month: string; isPartial: boolean };
  isByStaff: boolean;
  places: PlaceReport[];
  movements: Movement[];
}

export interface TeamMember {
  id: string;
  name: string;
  /** Null mientras no acepte la invitación. */
  email: string | null;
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
  amountCents: number;
  currency: string;
  /** A dónde pagarle al negocio; con esto no hay pago por la app. */
  direct: DirectPayment | null;
  paymentId: string | null;
  reference: string | null;
  publicKey: string | null;
  integritySignature: string | null;
  /** El backend permite aprobar el pago sin Wompi (modo de pruebas). */
  simulated: boolean;
}
