import { quote, turnsOfDay } from './turns';

const business = {
  // Domingo cerrado; lunes a sábado de 4 p. m. a 9:30 p. m.
  openingHours: [
    null,
    ...Array.from({ length: 6 }, () => ({ open: 960, close: 1290 })),
  ],
  nightStartsAt: 1080,
};
const service = {
  durationMinutes: 60,
  priceCents: 9_000_000,
  nightPriceCents: 12_000_000,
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
