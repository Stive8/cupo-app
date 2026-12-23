import type { Service } from './types/api';

const BORDER = 'M8 8H112V72H8Z';

export interface CourtKind {
  label: string;
  color: string;
  /** Líneas de la cancha vista desde arriba, en un lienzo de 120 × 80. */
  lines: string;
}

/** Más jugadores, cancha más grande y de verde más oscuro. */
function football(players: number): CourtKind {
  const label = `Fútbol ${players}`;
  if (players <= 7) {
    return {
      label,
      color: '#2A7A4E',
      lines: `${BORDER}M60 8V72M70 40A10 10 0 1 1 50 40A10 10 0 1 1 70 40M8 24A16 16 0 0 1 8 56M112 24A16 16 0 0 0 112 56`,
    };
  }
  if (players <= 9) {
    return {
      label,
      color: '#1D6240',
      lines: `${BORDER}M60 8V72M70 40A10 10 0 1 1 50 40A10 10 0 1 1 70 40M8 22H24V58H8M112 22H96V58H112`,
    };
  }
  return {
    label,
    color: '#15492F',
    lines: `${BORDER}M60 8V72M69 40A9 9 0 1 1 51 40A9 9 0 1 1 69 40M8 22H24V58H8M112 22H96V58H112M8 32H14V48H8M112 32H106V48H112M24 34A8 8 0 0 1 24 46M96 34A8 8 0 0 0 96 46`,
  };
}

/** Las que se ofrecen de una vez. El negocio puede escribir otra. */
export const COURT_KINDS: Record<string, CourtKind> = {
  football_5: football(5),
  football_6: football(6),
  football_7: football(7),
  football_8: football(8),
  football_9: football(9),
  football_11: football(11),
  tennis: {
    label: 'Tenis',
    color: '#B0532A',
    lines: `${BORDER}M8 16H112M8 64H112M32 16V64M88 16V64M32 40H88M60 4V76`,
  },
  padel: {
    label: 'Pádel',
    color: '#2A5FA3',
    lines: `${BORDER}M60 8V72M26 8V72M94 8V72M26 40H94`,
  },
  basketball: {
    label: 'Baloncesto',
    color: '#8F5E22',
    lines: `${BORDER}M60 8V72M69 40A9 9 0 1 1 51 40A9 9 0 1 1 69 40M8 30H28V50H8M112 30H92V50H112M8 14H18A26 26 0 0 1 18 66H8M112 14H102A26 26 0 0 0 102 66H112`,
  },
};

const UNKNOWN: CourtKind = { label: 'Cancha', color: '#1D6240', lines: `${BORDER}M60 8V72` };

const CUSTOM = 'custom:';
/** Lo que cabe del nombre que escribe el negocio. */
export const MAX_KIND_LENGTH = 22;

export function courtKind(kind: string | null): CourtKind {
  if (!kind) return UNKNOWN;
  if (kind.startsWith(CUSTOM)) return { ...UNKNOWN, label: kind.slice(CUSTOM.length) };
  const players = Number(kind.match(/^football_(\d+)$/)?.[1]);
  return COURT_KINDS[kind] ?? (players ? football(players) : UNKNOWN);
}

const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * El tipo de cancha que escribió el negocio: "futbol 7" es el de la lista, y lo que
 * no esté queda con su nombre. Null si no sirve como nombre.
 */
export function kindFrom(text: string): string | null {
  const name = text.trim().replace(/\s+/g, ' ');
  const known = Object.entries(COURT_KINDS).find(([, { label }]) => plain(label) === plain(name));
  if (known) return known[0];
  const players = Number(plain(name).match(/^futbol (?:de )?(\d{1,2})$/)?.[1]);
  if (players >= 2 && players <= 15) return `football_${players}`;
  if (name.length > MAX_KIND_LENGTH || !/^[\p{L}\d][\p{L}\d .'-]+$/u.test(name)) return null;
  return `${CUSTOM}${name[0].toUpperCase()}${name.slice(1)}`;
}

/** Canchas iguales: a quien reserva le sirve cualquiera. */
export interface CourtGroup {
  /** Id de su primera cancha; sirve para nombrar el grupo en un enlace. */
  id: string;
  label: string;
  kind: string | null;
  durationMinutes: number;
  priceCents: number;
  nightPriceCents: number | null;
  weekendPriceCents: number | null;
  weekendNightPriceCents: number | null;
  courts: Service[];
}

export function groupCourts(courts: Service[]): CourtGroup[] {
  const groups = new Map<string, CourtGroup>();
  for (const court of [...courts].sort(byName)) {
    const { id, kind, durationMinutes } = court;
    const { priceCents, nightPriceCents, weekendPriceCents, weekendNightPriceCents } = court;
    const prices = { priceCents, nightPriceCents, weekendPriceCents, weekendNightPriceCents };
    const key = [kind, durationMinutes, ...Object.values(prices)].join();
    const group = groups.get(key);
    if (group) group.courts.push(court);
    else {
      const label = courtKind(kind).label;
      groups.set(key, { id, label, kind, durationMinutes, ...prices, courts: [court] });
    }
  }
  return [...groups.values()].sort((a, b) => a.priceCents - b.priceCents);
}

/** "Cancha 2" va antes que "Cancha 10". */
export function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'es', { numeric: true });
}

/** El primer "Cancha N" que no esté usado. */
export function nextCourtName(courts: { name: string }[]): string {
  let number = 1;
  while (courts.some((court) => court.name === `Cancha ${number}`)) number++;
  return `Cancha ${number}`;
}
