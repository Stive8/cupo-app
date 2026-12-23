import type { BookingView } from './types/api';

/** Por dónde salen los avisos y los códigos. */
export interface Channels {
  whatsapp: boolean;
  email: boolean;
  /** Lo que se comprueba con un código: el correo o el celular. */
  codes: 'email' | 'whatsapp';
}

/**
 * Por dónde le avisamos a quien reservó: "por WhatsApp" o "por correo". Null si no le
 * llega nada: ahí la app no puede decir "te avisamos". Lo que anotó el negocio a mano
 * lo avisa él.
 */
export function noticeOf(
  { whatsapp, email }: Channels,
  { byBusiness, customer }: Pick<BookingView, 'byBusiness' | 'customer'>,
): string | null {
  if (byBusiness) return null;
  if (whatsapp && customer.phone) return 'por WhatsApp';
  return email && customer.email ? 'por correo' : null;
}
