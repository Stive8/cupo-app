import type { BusinessVertical, Service, StaffMember } from './types/api';
import { byName } from './courts';

/** Tipos de negocio que ya se pueden abrir y reservar. */
export type OpenVertical = Extract<BusinessVertical, 'sports_field' | 'barbershop'>;

interface VerticalInfo {
  /** Para enlaces: `/?tipo=barberias`. */
  slug: string;
  /** Un negocio de este tipo. */
  name: string;
  plural: string;
  /** Cómo atiende, para reconocerse al registrarse. */
  note: string;
}

export const VERTICALS: Record<OpenVertical, VerticalInfo> = {
  sports_field: {
    slug: 'canchas',
    name: 'Canchas',
    plural: 'Canchas',
    note: 'Se alquilan por horas',
  },
  barbershop: {
    slug: 'barberias',
    name: 'Barbería',
    plural: 'Barberías',
    note: 'Cada barbero con su agenda',
  },
};

export const OPEN_VERTICALS = Object.keys(VERTICALS) as OpenVertical[];

export const verticalBySlug = (slug: string | undefined): OpenVertical | null =>
  OPEN_VERTICALS.find((vertical) => VERTICALS[vertical].slug === slug) ?? null;

/** La agenda es de cada persona que atiende, no de cada cancha. */
export const hasStaff = ({ vertical }: { vertical: BusinessVertical }) => vertical === 'barbershop';

/** Los servicios más comunes de una barbería, en el orden en que se muestran. */
export const BARBER_SERVICES = [
  { kind: 'haircut', name: 'Corte', durationMinutes: 30 },
  { kind: 'beard', name: 'Barba', durationMinutes: 30 },
  { kind: 'haircut_beard', name: 'Corte y barba', durationMinutes: 60 },
  { kind: 'eyebrows', name: 'Cejas', durationMinutes: 15 },
  { kind: 'kids_haircut', name: 'Corte para niño', durationMinutes: 30 },
];

export const SERVICE_DURATIONS = [15, 30, 45, 60, 75, 90, 120];

/** Lo más pedido primero y, al final, lo que agregó el negocio. */
export function sortServices<T extends Pick<Service, 'kind' | 'name'>>(services: T[]): T[] {
  const rank = ({ kind }: T) => {
    const index = BARBER_SERVICES.findIndex((each) => each.kind === kind);
    return index < 0 ? BARBER_SERVICES.length : index;
  };
  return [...services].sort((a, b) => rank(a) - rank(b) || byName(a, b));
}

/** Sin lista, hace todos los servicios. */
export const doesService = ({ serviceIds }: Pick<StaffMember, 'serviceIds'>, serviceId: string) =>
  serviceIds === null || serviceIds.includes(serviceId);

const STAFF_COLORS = ['#22344F', '#7A3B2E', '#3F5E3A', '#5A3D6B', '#6B4E1E'];

export const staffColor = (index: number) => STAFF_COLORS[index % STAFF_COLORS.length];
