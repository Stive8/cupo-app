import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { holidayOf } from '../src/common/holidays';
import { addDays, atMinute, weekdayOf } from '../src/common/time';
import { createTestApp } from './utils/test-app';
import {
  bogotaDay,
  businessBody,
  createActiveBusiness,
  createBooking,
  newCustomer,
  registerOwner,
  TestUser,
} from './utils/fixtures';

const everyDay = (open: number, close: number) =>
  Array.from({ length: 7 }, () => ({ open, close }));

const NEXT_DAYS = Array.from({ length: 85 }, (_, i) =>
  addDays(bogotaDay(new Date().toISOString()), i + 3),
);
/** Un viernes corriente, seguido de un sábado. */
const FRIDAY = NEXT_DAYS.find(
  (day) => weekdayOf(day) === 5 && !holidayOf(day),
)!;
const SATURDAY = addDays(FRIDAY, 1);
const HOLIDAY = NEXT_DAYS.find(
  (day) => holidayOf(day) && ![0, 6].includes(weekdayOf(day)),
)!;

const hour = (day: string, hours: number) =>
  atMinute(day, hours * 60).toISOString();

interface Turn {
  startTime: string;
  priceCents: number;
}

describe('Late nights, weekends and holidays (e2e)', () => {
  let app: INestApplication;
  let owner: TestUser;

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    owner = await registerOwner(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const get = async (path: string) =>
    (
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(200)
    ).body.data;

  const patch = (id: string, body: object) =>
    request(app.getHttpServer())
      .patch(`/businesses/${id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send(body);

  const freeOn = async (businessId: string, day: string): Promise<Turn[]> =>
    (await get(`/agenda/${businessId}/free?from=${day}&days=1`)).flatMap(
      (each: { turns: Turn[] }) => each.turns,
    );

  const court = {
    name: 'Cancha 1',
    kind: 'football_5',
    durationMinutes: 60,
    priceCents: 5_000_000,
    nightPriceCents: 7_000_000,
    weekendPriceCents: 6_000_000,
    weekendNightPriceCents: 9_000_000,
  };
  /** De 5 p. m. a 2 a. m. */
  const lateBusiness = () =>
    createActiveBusiness(app, owner.token, {
      openingHours: everyDay(17 * 60, 26 * 60),
      nightStartsAt: 18 * 60,
      services: [court],
    });

  it('offers and books the small hours as part of the night before', async () => {
    const id = await lateBusiness();
    const turns = await freeOn(id, FRIDAY);
    expect(turns).toHaveLength(9);
    expect(turns.at(-1)).toMatchObject({
      startTime: hour(SATURDAY, 1),
      priceCents: court.nightPriceCents,
    });
    // El sábado empieza a las 5 p. m., con su precio.
    expect((await freeOn(id, SATURDAY))[0]).toMatchObject({
      startTime: hour(SATURDAY, 17),
      priceCents: court.weekendPriceCents,
    });

    const [{ id: serviceId }] = await get(`/services/business/${id}`);
    const booking = await createBooking(
      app,
      newCustomer(),
      serviceId,
      hour(FRIDAY, 23),
      3,
    );
    expect(booking.totalCents).toBe(3 * court.nightPriceCents);
    const starts = (await freeOn(id, FRIDAY)).map((turn) => turn.startTime);
    expect(starts).not.toContain(hour(SATURDAY, 0));
    expect(starts).not.toContain(hour(SATURDAY, 1));
  });

  it('shows the owner the whole night in one day, and only there', async () => {
    const id = await lateBusiness();
    const [{ id: serviceId }] = await get(`/services/business/${id}`);
    await createBooking(app, newCustomer(), serviceId, hour(SATURDAY, 1));
    const bookingsOn = (day: string) =>
      get(`/bookings/business/${id}?day=${day}`);
    expect(await bookingsOn(FRIDAY)).toMatchObject([{ day: FRIDAY }]);
    expect(await bookingsOn(SATURDAY)).toEqual([]);
    expect(await get(`/agenda/${id}?day=${FRIDAY}`)).toMatchObject({
      startTime: hour(FRIDAY, 2),
      endTime: hour(SATURDAY, 2),
      holiday: null,
    });

    // Si deja de abrir de madrugada, la reserva hecha pasa a verse el sábado.
    await patch(id, { openingHours: everyDay(17 * 60, 24 * 60) }).expect(200);
    expect(await bookingsOn(FRIDAY)).toEqual([]);
    expect(await bookingsOn(SATURDAY)).toHaveLength(1);
  });

  it('moves a booking into the small hours', async () => {
    const id = await lateBusiness();
    const [{ id: serviceId }] = await get(`/services/business/${id}`);
    const booking = await createBooking(
      app,
      newCustomer(),
      serviceId,
      hour(FRIDAY, 17),
    );
    const options = await get(
      `/bookings/${booking.id}/move-options?day=${FRIDAY}`,
    );
    expect(options.at(-1)).toMatchObject({ startTime: hour(SATURDAY, 1) });
  });

  it('gives holidays their own hours and the weekend price', async () => {
    const id = await createActiveBusiness(app, owner.token, {
      openingHours: everyDay(8 * 60, 20 * 60),
      services: [court],
    });
    const like = await freeOn(id, HOLIDAY);
    expect(like).toHaveLength(12);
    expect(like[0].priceCents).toBe(court.weekendPriceCents);

    await patch(id, {
      hasHolidayHours: true,
      holidayHours: { open: 600, close: 720 },
    }).expect(200);
    expect(await freeOn(id, HOLIDAY)).toHaveLength(2);
    expect(await freeOn(id, FRIDAY)).toHaveLength(12);
    expect((await get(`/agenda/${id}?day=${HOLIDAY}`)).holiday).toBe(
      holidayOf(HOLIDAY),
    );

    await patch(id, { holidayHours: null }).expect(200);
    expect(await freeOn(id, HOLIDAY)).toEqual([]);
  });

  it('keeps barbers working past midnight', async () => {
    const id = await createActiveBusiness(app, owner.token, {
      vertical: 'barbershop',
      openingHours: everyDay(18 * 60, 25 * 60),
      services: [{ ...court, name: 'Corte', kind: 'haircut' }],
      // No trabaja los sábados: la madrugada del sábado sigue siendo del viernes.
      staff: [{ name: 'Andrés', daysOff: [6], serviceIndexes: null }],
    });
    const turns = await freeOn(id, FRIDAY);
    expect(turns.at(-1)!.startTime).toBe(hour(SATURDAY, 0));
    expect(await freeOn(id, SATURDAY)).toEqual([]);
    const [{ ranges }] = (await get(`/agenda/${id}?day=${FRIDAY}`)).staff;
    expect(ranges.at(-1).endTime).toBe(hour(SATURDAY, 1));
  });

  it('refuses schedules that make no sense', async () => {
    const create = (overrides: object) =>
      request(app.getHttpServer())
        .post('/businesses')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ ...businessBody(), ...overrides });
    // Más allá de las 5 a. m., más de 24 horas, y una noche sobre la mañana.
    await create({ openingHours: everyDay(600, 1741) }).expect(400);
    await create({ openingHours: everyDay(100, 1600) }).expect(400);
    await create({ openingHours: everyDay(120, 1561) }).expect(400);
    await create({ openingHours: everyDay(120, 1560) }).expect(201);
    await create({ holidayHours: { open: 700, close: 600 } }).expect(400);
  });
});
