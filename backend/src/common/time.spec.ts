import { addMonths } from './time';

const at = (text: string) => new Date(`${text}-05:00`);

describe('addMonths', () => {
  it.each([
    ['2026-12-23T15:30:00', 1, '2027-01-23T15:30:00'],
    ['2027-01-31T10:00:00', 1, '2027-02-28T10:00:00'],
    ['2027-08-31T23:30:00', 6, '2028-02-29T23:30:00'],
    ['2026-12-01T00:00:00', -1, '2026-11-01T00:00:00'],
    ['2026-01-15T00:00:00', 12, '2027-01-15T00:00:00'],
  ])('%s + %i', (from, months, to) => {
    expect(addMonths(at(from), months)).toEqual(at(to));
  });
});
