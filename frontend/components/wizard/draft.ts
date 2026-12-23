import type { BusinessInput, CourtInput, NewStaffInput } from '@/app/panel/actions';
import { courtKind } from '@/lib/courts';
import { formatPhone, isPhone } from '@/lib/format';
import type { City, DayHours, DirectPayment, ManagedBusiness, Service } from '@/lib/types/api';
import { BARBER_SERVICES, hasStaff, type OpenVertical } from '@/lib/verticals';

export interface CourtDraft {
  id: string;
  kind: string | null;
  name: string;
  durationMinutes: number;
  /** En pesos, como se escriben. */
  price: number;
  nightPrice: number;
  /** De sábados, domingos y festivos. */
  weekendPrice: number;
  weekendNightPrice: number;
  /** Canchas que comparten precio y se cambian juntas. */
  group: string;
}

/** Servicio de una barbería. Los comunes ya están en la lista, apagados. */
export interface ServiceDraft {
  id: string;
  kind: string | null;
  name: string;
  durationMinutes: number;
  /** En pesos. */
  price: number;
  offered: boolean;
}

export interface StaffDraft {
  id: string;
  name: string;
  /** 0 es domingo. */
  daysOff: number[];
  /** Los servicios que no hace; así, lo que se agregue después lo hacen todos. */
  skips: string[];
}

export interface Draft {
  /** Null mientras no elija. */
  vertical: OpenVertical | null;
  name: string;
  /** Al que escriben los clientes. */
  phone: string;
  city: City | null;
  address: string;
  courts: CourtDraft[];
  services: ServiceDraft[];
  /** Lo que está escribiendo en "Otro servicio", sin agregar todavía. */
  newService: string;
  staff: StaffDraft[];
  newStaff: string;
  durationMinutes: number;
  hours: DayHours[];
  /** Si los festivos abren a otras horas, o no abren. */
  hasHolidayHours: boolean;
  holidayHours: DayHours;
  hasWeekendPrice: boolean;
  hasNightPrice: boolean;
  nightStartsAt: number;
  depositPercentage: number;
  /** A dónde le pagan el anticipo; todo vacío si no lo recibe directo. */
  payHolder: string;
  payNequi: string;
  payBreb: string;
}

export type StepName =
  | 'tipo'
  | 'nombre'
  | 'lugar'
  | 'canchas'
  | 'nombres'
  | 'duracion'
  | 'servicios'
  | 'barberos'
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

const BARBERSHOP_HOURS: DayHours[] = DAY_NAMES.map((_, day) =>
  day === 0 ? null : { open: 9 * 60, close: 20 * 60 },
);

/** Con lo que empieza cada tipo de negocio. */
const DEFAULTS: Record<OpenVertical, Pick<Draft, 'hours' | 'depositPercentage'>> = {
  sports_field: { hours: DEFAULT_HOURS, depositPercentage: 0 },
  barbershop: { hours: BARBERSHOP_HOURS, depositPercentage: 0 },
};

/** Al cambiar de tipo, el horario y el anticipo vuelven a lo usual de ese tipo. */
export function chooseVertical(draft: Draft, vertical: OpenVertical): Partial<Draft> {
  // Los borradores de antes no decían el tipo: eran de canchas.
  const isSame = vertical === (draft.vertical ?? 'sports_field');
  return { vertical, ...(!isSame && DEFAULTS[vertical]) };
}

export const isBarbershop = ({ vertical }: Pick<Draft, 'vertical'>) => vertical === 'barbershop';

export const EMPTY_DRAFT: Draft = {
  vertical: null,
  name: '',
  phone: '',
  city: null,
  address: '',
  courts: [],
  services: BARBER_SERVICES.map((service) => ({
    ...service,
    id: service.kind,
    price: 0,
    offered: service.kind === 'haircut',
  })),
  newService: '',
  staff: [],
  newStaff: '',
  durationMinutes: 60,
  hasHolidayHours: false,
  holidayHours: null,
  hasWeekendPrice: false,
  hasNightPrice: false,
  nightStartsAt: 18 * 60,
  payHolder: '',
  payNequi: '',
  payBreb: '',
  ...DEFAULTS.sports_field,
};

export const MIN_PRICE = 1000;

export function draftFrom(business: ManagedBusiness, courts: Service[], cities: City[]): Draft {
  const isStaffed = hasStaff(business);
  return {
    ...EMPTY_DRAFT,
    vertical: isStaffed ? 'barbershop' : 'sports_field',
    services: isStaffed
      ? courts.map(({ id, kind, name, durationMinutes, priceCents }) => ({
          id,
          kind,
          name,
          durationMinutes,
          price: priceCents / 100,
          offered: true,
        }))
      : [],
    name: business.name,
    phone: formatPhone(business.phone ?? ''),
    city: cities.find((city) => city.code === business.cityCode) ?? null,
    address: business.address,
    hours: business.openingHours,
    hasHolidayHours: business.hasHolidayHours,
    holidayHours: business.holidayHours,
    hasWeekendPrice: courts.some((court) => court.weekendPriceCents !== null),
    hasNightPrice: business.nightStartsAt !== null,
    nightStartsAt: business.nightStartsAt ?? EMPTY_DRAFT.nightStartsAt,
    // Sin a dónde pagarlo no se le pide a nadie, aunque haya quedado un porcentaje.
    depositPercentage: business.hasDirectPayment ? business.depositPercentage : 0,
    payHolder: business.directPayment?.holder ?? '',
    payNequi: formatPhone(business.directPayment?.nequi ?? ''),
    payBreb: business.directPayment?.breb ?? '',
    courts: courts.map((court) => ({
      id: court.id,
      kind: court.kind,
      name: court.name,
      durationMinutes: court.durationMinutes,
      price: court.priceCents / 100,
      nightPrice: (court.nightPriceCents ?? 0) / 100,
      // La que no tenga precio de fin de semana cobra el de siempre.
      weekendPrice: (court.weekendPriceCents ?? court.priceCents) / 100,
      weekendNightPrice:
        (court.weekendNightPriceCents ??
          court.weekendPriceCents ??
          court.nightPriceCents ??
          court.priceCents) / 100,
      group: [
        court.kind,
        court.durationMinutes,
        court.priceCents,
        court.nightPriceCents,
        court.weekendPriceCents,
        court.weekendNightPriceCents,
      ].join(),
    })),
  };
}

/** Qué falta en un paso para poder seguir; vacío si está completo. */
export function problemIn(step: StepName, draft: Draft): string {
  switch (step) {
    case 'tipo':
      return draft.vertical ? '' : 'Elige uno para continuar.';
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
    case 'servicios': {
      const services = offeredServices(draft);
      const missing = services.find(({ price }) => price < MIN_PRICE);
      if (services.length === 0) return 'Elige al menos un servicio.';
      return missing
        ? `Escribe el precio de ${missing.name.toLowerCase()}. El mínimo es $1.000.`
        : '';
    }
    case 'barberos': {
      const idle = draft.staff.find((member) => skillsOf(draft, member).length === 0);
      if (draft.staff.length === 0) return 'Agrega al menos un barbero. Si trabajas solo, ponte tú.';
      return idle ? `Elige al menos un servicio para ${idle.name}.` : '';
    }
    case 'horario':
      return draft.hours.some(Boolean) ? '' : 'Abre al menos un día para recibir reservas.';
    case 'precio': {
      const missing = draft.courts.find((court) => priceProblem(court, draft));
      return missing
        ? `Escribe el precio de ${courtKind(missing.kind).label}. El mínimo es $1.000.`
        : '';
    }
    case 'anticipo':
      return draft.depositPercentage > 0 ? directPaymentProblem(draft) : '';
    default:
      return '';
  }
}

function directPaymentProblem({ payHolder, payNequi, payBreb }: Draft): string {
  const holder = payHolder.trim();
  const breb = payBreb.trim();
  if (!payNequi && !breb) return 'Escribe tu Nequi o tu llave Bre-B, para que sepan a dónde pagarte.';
  if (payNequi && !isPhone(payNequi)) return 'El Nequi es un celular de 10 dígitos que empieza por 3.';
  if (breb && !/^\S{4,92}$/.test(breb)) return 'Escribe la llave Bre-B completa y sin espacios.';
  return holder ? '' : 'Escribe a nombre de quién está la cuenta, para que tus clientes la reconozcan.';
}

/** Null si no la puso, o si quedó a medias al pasar a no pedir anticipo. */
function toDirectPayment(draft: Draft): DirectPayment | null {
  const holder = draft.payHolder.trim();
  if (!holder || directPaymentProblem(draft)) return null;
  return { holder, nequi: draft.payNequi || null, breb: draft.payBreb.trim() || null };
}

export const offeredServices = (draft: Pick<Draft, 'services'>) =>
  draft.services.filter(({ offered }) => offered);

export const skillsOf = (draft: Pick<Draft, 'services'>, { skips }: StaffDraft) =>
  offeredServices(draft).filter(({ id }) => !skips.includes(id));

// `crypto.randomUUID` no existe al abrir la app desde la red local, sin https.
const newId = () => `${Date.now()}-${Math.random()}`;

/** Suma lo que quedó escrito sin tocar "Agregar", para que no se pierda al seguir. */
export function addTyped(draft: Draft): Draft {
  const service = draft.newService.trim();
  const member = draft.newStaff.trim();
  return {
    ...draft,
    newService: '',
    newStaff: '',
    services: service
      ? [
          ...draft.services,
          { id: newId(), kind: null, name: service, durationMinutes: 30, price: 0, offered: true },
        ]
      : draft.services,
    staff: member
      ? [...draft.staff, { id: newId(), name: member, daysOff: [], skips: [] }]
      : draft.staff,
  };
}

export type Prices = Pick<
  CourtDraft,
  'price' | 'nightPrice' | 'weekendPrice' | 'weekendNightPrice'
>;
export type PriceRules = Pick<Draft, 'hasNightPrice' | 'hasWeekendPrice'>;

export const MIN_PRICE_MESSAGE = 'Escribe el precio. El mínimo es $1.000.';

export function priceProblem(
  { price, nightPrice, weekendPrice, weekendNightPrice }: Prices,
  { hasNightPrice, hasWeekendPrice }: PriceRules,
): string {
  const needed = [
    price,
    ...(hasNightPrice ? [nightPrice] : []),
    ...(hasWeekendPrice ? [weekendPrice] : []),
    ...(hasWeekendPrice && hasNightPrice ? [weekendNightPrice] : []),
  ];
  if (needed.every((each) => each >= MIN_PRICE)) return '';
  return needed.length > 1
    ? 'Escribe todos los precios. El mínimo es $1.000.'
    : MIN_PRICE_MESSAGE;
}

/** Los precios como los guarda el servidor. */
export const toPriceInput = (
  { price, nightPrice, weekendPrice, weekendNightPrice }: Prices,
  { hasNightPrice, hasWeekendPrice }: PriceRules,
) => ({
  priceCents: price * 100,
  nightPriceCents: hasNightPrice ? nightPrice * 100 : null,
  weekendPriceCents: hasWeekendPrice ? weekendPrice * 100 : null,
  weekendNightPriceCents: hasWeekendPrice && hasNightPrice ? weekendNightPrice * 100 : null,
});

export function toBusinessInput(draft: Draft): BusinessInput {
  return {
    name: draft.name,
    phone: draft.phone,
    address: draft.address,
    cityCode: draft.city?.code ?? '',
    openingHours: draft.hours,
    hasHolidayHours: draft.hasHolidayHours,
    holidayHours: draft.holidayHours,
    nightStartsAt: draft.hasNightPrice ? draft.nightStartsAt : null,
    depositPercentage: draft.depositPercentage,
    directPayment: toDirectPayment(draft),
  };
}

export function toCourtInput(court: CourtDraft, rules: PriceRules): CourtInput {
  return {
    name: court.name,
    kind: court.kind,
    durationMinutes: court.durationMinutes,
    ...toPriceInput(court, rules),
  };
}

export const toServiceInput = (service: ServiceDraft): CourtInput => ({
  name: service.name,
  kind: service.kind,
  durationMinutes: service.durationMinutes,
  priceCents: service.price * 100,
  nightPriceCents: null,
  weekendPriceCents: null,
  weekendNightPriceCents: null,
});

/** El negocio aún no existe: los servicios van por su puesto en la lista. */
export function toStaffInput(draft: Draft, member: StaffDraft): NewStaffInput {
  const services = offeredServices(draft);
  const skills = skillsOf(draft, member);
  return {
    name: member.name,
    daysOff: member.daysOff,
    serviceIndexes:
      skills.length === services.length ? null : skills.map((skill) => services.indexOf(skill)),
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
