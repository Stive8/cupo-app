import type { PremiumKind } from './types/api';

/** Por qué un negocio tiene Premium: como se lo decimos a él y en la lista de Reservanza. */
export const PREMIUM_KINDS: Record<PremiumKind, { label: string; status: string }> = {
  trial: { label: 'Prueba', status: 'Lo estás probando gratis' },
  paid: { label: 'Pagado', status: 'Lo tienes activo' },
  founder: {
    label: 'Fundador',
    status: 'Eres de los primeros negocios de Reservanza: lo tienes gratis',
  },
  courtesy: { label: 'Cortesía', status: 'Lo tienes de cortesía' },
};
