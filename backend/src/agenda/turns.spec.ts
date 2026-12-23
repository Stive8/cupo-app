import { hasOverlappingDays, workdayOf } from '../businesses/schedule';
import { quote, turnsOfDay } from './turns';

const business = {
  // Domingo cerrado; lunes a sábado de 4 p. m. a 9:30 p. m.
  openingHours: [
    null,
    ...Array.from({ length: 6 }, () => ({ open: 960, close: 1290 })),
  ],
  nightStartsAt: 1080,
  hasHolidayHours: false,
  holidayHours: null,
};
const service: Parameters<typeof turnsOfDay>[1] = {
  durationMinutes: 60,
  priceCents: 9_000_000,
  nightPriceCents: 12_000_000,
  weekendPriceCents: null,
  weekendNightPriceCents: null,
};
const MONDAY = '2027-01-04';
const at = (time: string) => new Date(`${MONDAY}T${time}:00-05:00`);

describe('turnsOfDay', () => {
  it('lists the turns that fit, in Colombian time, with day and night prices', () => {
    const turns = turnsOfDay(business, service, MONDAY);
    expect(turns.map((t) => t.startTime.toISOString())).toEqual([
      '2027-01-04T21:00:00.000Z',
      '2027-01-04T22:00:00.000Z',
      '2027-01-04T23:00:00.000Z',
      '2027-01-05T00:00:00.000Z',
      '2027-01-05T01:00:00.000Z',
    ]);
    expect(turns.map((t) => t.priceCents / 1_000_000)).toEqual([
      9, 9, 12, 12, 12,
    ]);
  });

  it('has no turns on a closed day', () => {
    expect(turnsOfDay(business, service, '2027-01-03')).toEqual([]);
  });

  it('reaches midnight', () => {
    const late = {
      ...business,
      openingHours: business.openingHours.map(() => ({
        open: 1320,
        close: 1440,
      })),
    };
    const turns = turnsOfDay(late, service, MONDAY);
    expect(turns.at(-1)!.endTime.toISOString()).toBe(
      '2027-01-05T05:00:00.000Z',
    );
  });
});

describe('quote', () => {
  it('adds up the price of each turn', () => {
    expect(quote(business, service, at('17:00'), 2)).toEqual({
      startTime: at('17:00'),
      endTime: at('19:00'),
      totalCents: 21_000_000,
    });
  });

  it('uses one price all day when there is no night price', () => {
    const flat = { ...service, nightPriceCents: null };
    expect(quote(business, flat, at('20:00'), 1)?.totalCents).toBe(9_000_000);
    const always = { ...business, nightStartsAt: null };
    expect(quote(always, service, at('20:00'), 1)?.totalCents).toBe(9_000_000);
  });

  it('refuses times outside the schedule', () => {
    expect(quote(business, service, at('17:30'), 1)).toBeNull();
    expect(quote(business, service, at('15:00'), 1)).toBeNull();
    expect(quote(business, service, at('20:00'), 2)).toBeNull();
    expect(quote(business, service, at('16:00'), 0)).toBeNull();
    expect(quote(business, service, at('16:00'), 4)).toBeNull();
  });
});

describe('after midnight', () => {
  // Abre a las 10 p. m. y cierra a las 2 a. m., menos el domingo.
  const late = {
    ...business,
    openingHours: business.openingHours.map(
      (hours) => hours && { open: 1320, close: 1560 },
    ),
  };
  const FRIDAY = '2027-01-15';
  const saturday = (time: string) => new Date(`2027-01-16T${time}:00-05:00`);

  it('keeps the small hours in the night they belong to', () => {
    const turns = turnsOfDay(late, service, FRIDAY);
    expect(turns).toHaveLength(4);
    expect(turns.at(-1)!.endTime).toEqual(saturday('02:00'));
    expect(workdayOf(late, saturday('01:59'))).toBe(FRIDAY);
    expect(workdayOf(late, saturday('02:00'))).toBe('2027-01-16');
    expect(workdayOf(business, saturday('01:00'))).toBe('2027-01-16');
  });

  it('books across midnight, but not past closing time', () => {
    const start = new Date(`${FRIDAY}T23:00:00-05:00`);
    expect(quote(late, service, start, 3)?.endTime).toEqual(saturday('02:00'));
    expect(quote(late, service, saturday('01:00'), 2)).toBeNull();
  });

  it('charges the price of the night it belongs to', () => {
    const weekend = { ...service, weekendNightPriceCents: 15_000_000 };
    const cost = (at: Date) => quote(late, weekend, at, 1)?.totalCents;
    expect(cost(saturday('01:00'))).toBe(12_000_000);
    expect(cost(saturday('23:00'))).toBe(15_000_000);
    expect(cost(new Date('2027-01-17T01:00:00-05:00'))).toBe(15_000_000);
  });

  it('refuses a night that runs into the next opening', () => {
    expect(hasOverlappingDays(late)).toBe(false);
    const early = late.openingHours.map((hours, day) =>
      day === 6 ? { open: 60, close: 600 } : hours,
    );
    expect(hasOverlappingDays({ ...late, openingHours: early })).toBe(true);
    const holiday = {
      hasHolidayHours: true,
      holidayHours: { open: 60, close: 600 },
    };
    expect(hasOverlappingDays({ ...late, ...holiday })).toBe(true);
  });
});

describe('weekends and holidays', () => {
  const weekend: typeof service = {
    ...service,
    weekendPriceCents: 10_000_000,
    weekendNightPriceCents: 14_000_000,
  };
  const HOLIDAY = '2027-01-11'; // Lunes de Reyes Magos
  const prices = (day: string, offer = weekend) =>
    turnsOfDay(business, offer, day).map((turn) => turn.priceCents / 1_000_000);

  it('charges them apart from weekdays', () => {
    expect(prices(MONDAY)).toEqual([9, 9, 12, 12, 12]);
    expect(prices('2027-01-09')).toEqual([10, 10, 14, 14, 14]);
    expect(prices(HOLIDAY)).toEqual([10, 10, 14, 14, 14]);
  });

  it('uses the closest price when one is missing', () => {
    const noNight = { ...weekend, weekendNightPriceCents: null };
    expect(prices(HOLIDAY, noNight)).toEqual([10, 10, 10, 10, 10]);
    expect(prices(HOLIDAY, service)).toEqual([9, 9, 12, 12, 12]);
  });

  it('opens holidays at their own hours, or not at all', () => {
    const own = { ...business, hasHolidayHours: true };
    const short = { ...own, holidayHours: { open: 600, close: 720 } };
    expect(turnsOfDay(own, service, HOLIDAY)).toEqual([]);
    expect(turnsOfDay(short, service, HOLIDAY)).toHaveLength(2);
    expect(turnsOfDay(short, service, MONDAY)).toHaveLength(5);
  });
});
