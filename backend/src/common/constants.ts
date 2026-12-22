/** Minutos que se guarda la hora mientras el cliente paga el depósito. */
export const PENDING_HOLD_MINUTES = 15;
/** Horas mínimas antes del inicio para que el cliente cancele una reserva pagada. */
export const CANCELLATION_WINDOW_HOURS = 24;
/** Reservas sin pagar que un mismo cliente puede tener a la vez. */
export const MAX_PENDING_BOOKINGS = 3;

export const APP_TIME_ZONE = 'America/Bogota';
/** Colombia no tiene horario de verano, por eso el desfase es fijo. */
export const APP_UTC_OFFSET = '-05:00';
