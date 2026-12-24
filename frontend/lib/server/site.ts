import 'server-only';

/**
 * Mientras sea true, las páginas avisan que Reservanza está en pruebas y que no se
 * cobra nada. Antes de recibir pagos reales: pasarlo a false y volver a revisar
 * privacidad, términos y cancelaciones.
 */
export const IS_TRIAL = true;

/** Fecha desde la que rigen la política de datos y los términos. Cambiarla si cambia el texto. */
export const LEGAL_SINCE = '23 de diciembre de 2026';

export interface Contact {
  /** Quién responde por Reservanza y por los datos. */
  name: string | null;
  city: string | null;
  email: string | null;
  /** 10 dígitos, sin +57. */
  whatsapp: string | null;
  /** Inventado para las pruebas: se muestra sin enlaces, porque el correo o el número pueden ser de otra persona. */
  isExample: boolean;
}

const EXAMPLE: Contact = {
  name: null,
  city: null,
  email: 'contacto@ejemplo.com',
  whatsapp: '3000000000',
  isExample: true,
};

const read = (key: string) => process.env[key]?.trim() || null;

/** Sale del .env y no del código porque el repositorio es público. */
export function getContact(): Contact {
  const contact = {
    name: read('CONTACT_NAME'),
    city: read('CONTACT_CITY'),
    email: read('CONTACT_EMAIL'),
    whatsapp: read('CONTACT_WHATSAPP')?.replace(/\D/g, '').slice(-10) || null,
    isExample: false,
  };
  return IS_TRIAL && !contact.email && !contact.whatsapp ? EXAMPLE : contact;
}
