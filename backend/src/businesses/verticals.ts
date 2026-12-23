import { BusinessVertical } from './entities/business.entity';

/** Tipos de negocio que ya se pueden abrir. Los demás del enum llegan después. */
export const OPEN_VERTICALS = [
  BusinessVertical.SPORTS_FIELD,
  BusinessVertical.BARBERSHOP,
];

/** Lo que distingue a cada tipo de negocio; el resto de la app es igual para todos. */
interface VerticalRules {
  /** Cada persona atiende con su propia agenda; sin esto, la agenda es del servicio. */
  hasStaff: boolean;
  /** Con el que nace si el negocio no elige. Cero: se reserva sin pagar nada. */
  defaultDepositPercentage: number;
  /** Tipos de servicio que se pueden elegir, como expresiones regulares. */
  kinds: string[];
}

const RULES: Record<string, VerticalRules> = {
  [BusinessVertical.SPORTS_FIELD]: {
    hasStaff: false,
    defaultDepositPercentage: 30,
    kinds: [
      // De cuántos jugadores por equipo lo diga el negocio.
      'football_([2-9]|1[0-5])',
      'tennis',
      'padel',
      'basketball',
      // Lo que no está en la lista, con el nombre que le ponga el negocio.
      "custom:[\\p{L}\\d][\\p{L}\\d .'-]{1,21}",
    ],
  },
  [BusinessVertical.BARBERSHOP]: {
    hasStaff: true,
    defaultDepositPercentage: 0,
    kinds: ['haircut', 'beard', 'haircut_beard', 'eyebrows', 'kids_haircut'],
  },
};

export const rulesOf = ({
  vertical,
}: {
  vertical: BusinessVertical;
}): VerticalRules => RULES[vertical] ?? RULES[BusinessVertical.SPORTS_FIELD];

export const KIND_PATTERN = new RegExp(
  `^(${Object.values(RULES)
    .flatMap(({ kinds }) => kinds)
    .join('|')})$`,
  'u',
);
