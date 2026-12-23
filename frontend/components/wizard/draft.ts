import type { BusinessInput, CourtInput } from '@/app/panel/actions';
import { courtKind } from '@/lib/courts';
import { formatPhone, isPhone } from '@/lib/format';
import type { Business, City, DayHours, Service } from '@/lib/types/api';

export interface CourtDraft {
  id: string;
  kind: string | null;
  name: string;
  durationMinutes: number;
  /** En pesos, como se escriben. */
  price: number;
  nightPrice: number;
  /** Canchas que comparten precio y se cambian juntas. */
  group: string;
}

export interface Draft {
  name: string;
  /** Al que escriben los clientes. */
  phone: string;
  city: City | null;
  address: string;
  courts: CourtDraft[];
  durationMinutes: number;
  hours: DayHours[];
  hasNightPrice: boolean;
  nightStartsAt: number;
  depositPercentage: number;
}

export type StepName =
  | 'nombre'
  | 'lugar'
  | 'canchas'
  | 'nombres'
  | 'duracion'
  | 'horario'
  | 'precio'
  | 'anticipo'
  | 'revisar';

export const WEEKDAYS = [1, 2, 3, 4, 5];
export const DAY_NAMES = [
  'Domingos',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábados',
];

export const DEFAULT_HOURS: DayHours[] = DAY_NAMES.map((_, day) =>
  day === 0 ? { open: 7 * 60, close: 20 * 60 } : { open: 6 * 60, close: 23 * 60 },
);

export const EMPTY_DRAFT: Draft = {
  name: '',
  phone: '',
  city: null,
  address: '',
  courts: [],
  durationMinutes: 60,
  hours: DEFAULT_HOURS,
  hasNightPrice: false,
  nightStartsAt: 18 * 60,
  depositPercentage: 30,
};

const MIN_PRICE = 1000;

export function draftFrom(business: Business, courts: Service[], cities: City[]): Draft {
  return {
    ...EMPTY_DRAFT,
    name: business.name,
    phone: formatPhone(business.phone ?? ''),
    city: cities.find((city) => city.code === business.cityCode) ?? null,
    address: business.address,
    hours: business.openingHours,
    hasNightPrice: business.nightStartsAt !== null,
    nightStartsAt: business.nightStartsAt ?? EMPTY_DRAFT.nightStartsAt,
    depositPercentage: business.depositPercentage,
    courts: courts.map((court) => ({
      id: court.id,
      kind: court.kind,
      name: court.name,
      durationMinutes: court.durationMinutes,
      price: court.priceCents / 100,
      nightPrice: (court.nightPriceCents ?? 0) / 100,
      group: [court.kind, court.durationMinutes, court.priceCents, court.nightPriceCents].join(),
    })),
  };
}

/** Qué falta en un paso para poder seguir; vacío si está completo. */
export function problemIn(step: StepName, draft: Draft): string {
  switch (step) {
    case 'nombre':
      if (!draft.name.trim()) return 'Escribe el nombre de tu negocio para continuar.';
      return isPhone(draft.phone)
        ? ''
        : 'Escribe un celular de 10 dígitos que empiece por 3, para que tus clientes te escriban.';
    case 'lugar':
      if (!draft.city) return 'Elige tu ciudad de la lista para que te encuentren.';
      return draft.address.trim()
        ? ''
        : 'Escribe la dirección para que tus clientes sepan llegar.';
    case 'canchas':
      return draft.courts.length ? '' : 'Suma al menos una cancha con el botón +.';
    case 'nombres':
      return draft.courts.every((court) => court.name.trim())
        ? ''
        : 'Hay una cancha sin nombre. Ponle uno para distinguirla en la agenda.';
    case 'horario':
      return draft.hours.some(Boolean) ? '' : 'Abre al menos un día para recibir reservas.';
    case 'precio': {
      const missing = draft.courts.find(
        (court) =>
          court.price < MIN_PRICE || (draft.hasNightPrice && court.nightPrice < MIN_PRICE),
      );
      return missing
        ? `Escribe el precio de ${courtKind(missing.kind).label}. El mínimo es $1.000.`
        : '';
    }
    default:
      return '';
  }
}

export function priceProblem(price: number, nightPrice: number | null): string {
  return price < MIN_PRICE || (nightPrice !== null && nightPrice < MIN_PRICE)
    ? 'Escribe el precio. El mínimo es $1.000.'
    : '';
}

export function toBusinessInput(draft: Draft): BusinessInput {
  return {
    name: draft.name,
    phone: draft.phone,
    address: draft.address,
    cityCode: draft.city?.code ?? '',
    openingHours: draft.hours,
    nightStartsAt: draft.hasNightPrice ? draft.nightStartsAt : null,
    depositPercentage: draft.depositPercentage,
  };
}

export function toCourtInput(court: CourtDraft, hasNightPrice: boolean): CourtInput {
  return {
    name: court.name,
    kind: court.kind,
    durationMinutes: court.durationMinutes,
    priceCents: court.price * 100,
    nightPriceCents: hasNightPrice ? court.nightPrice * 100 : null,
  };
}

/** Lunes a viernes se muestra junto mientras los cinco días abran igual. */
export function sameWeekdays(hours: DayHours[]): boolean {
  return WEEKDAYS.every((day) => JSON.stringify(hours[day]) === JSON.stringify(hours[1]));
}

export function dayGroups(separate: boolean): { label: string; days: number[] }[] {
  const single = (day: number) => ({ label: DAY_NAMES[day], days: [day] });
  return separate
    ? [...WEEKDAYS, 6, 0].map(single)
    : [{ label: 'Lunes a viernes', days: WEEKDAYS }, single(6), single(0)];
}
