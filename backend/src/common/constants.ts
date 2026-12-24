/** Cómo se llama la app en los correos y mensajes. */
export const APP_NAME = 'Reservanza';

/** Minutos que se guarda la hora mientras el cliente paga el depósito por la app. */
export const PENDING_HOLD_MINUTES = 15;
/**
 * Horas que se guarda cuando el anticipo se le paga al negocio: alcanza para que
 * vea por la mañana lo que le pagaron de noche.
 */
export const DIRECT_HOLD_HOURS = 12;
/** Horas mínimas antes del inicio para que el cliente cancele una reserva pagada. */
export const CANCELLATION_WINDOW_HOURS = 24;
/** Reservas sin pagar que un mismo cliente puede tener a la vez. */
export const MAX_PENDING_BOOKINGS = 3;

/** Turnos seguidos que caben en una misma reserva. */
export const MAX_TURNS = 3;
/** Reservas próximas sin anticipo que un celular puede tener en un mismo negocio. */
export const MAX_UNPAID_BOOKINGS = 3;
/** Cada cuánto se ofrece una hora de inicio en las citas con una persona. */
export const APPOINTMENT_STEP_MINUTES = 30;
/** Días hacia adelante que un cliente puede reservar. */
export const MAX_ADVANCE_DAYS = 90;

export const APP_TIME_ZONE = 'America/Bogota';
/** Colombia no tiene horario de verano, por eso el desfase es fijo. */
export const APP_UTC_OFFSET = '-05:00';

/** Reservanza Premium, por negocio y por mes. */
export const PREMIUM_PRICE_CENTS = 1_990_000;
export const PREMIUM_TRIAL_DAYS = 30;
/** Un cliente frecuente que no ha vuelto en estos días dejó de venir. */
export const LAPSED_DAYS = 30;

/** Dirección de la web cuando no hay `APP_URL`, para los enlaces de los avisos. */
export const DEFAULT_APP_URL = 'http://localhost:3001';
