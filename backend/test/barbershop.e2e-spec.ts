import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/test-app';
import {
  at,
  bogotaDay,
  businessBody,
  newCustomer,
  registerOwner,
  simulatePayment,
  TestCustomer,
} from './utils/fixtures';

const NINE_TO_FIVE = Array.from({ length: 7 }, () => ({
  open: 540,
  close: 1020,
}));

const weekday = (iso: string) =>
  new Date(`${bogotaDay(iso)}T00:00:00Z`).getUTCDay();

const minutesAfter = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

interface Staff {
  id: string;
  name: string;
  serviceIds: string[] | null;
}

interface Shop {
  id: string;
  token: string;
  cut: string;
  brows: string;
  andres: string;
  camila: string;
}

describe('Barberías (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ['Authorization', `Bearer ${token}`] as const;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => app.close());

  const shopBody = (overrides: object = {}) => ({
    ...businessBody({
      name: 'Barbería de prueba',
      openingHours: NINE_TO_FIVE,
      services: [
        {
          name: 'Corte',
          kind: 'haircut',
          durationMinutes: 30,
          priceCents: 2_500_000,
        },
        {
          name: 'Cejas',
          kind: 'eyebrows',
          durationMinutes: 15,
          priceCents: 1_000_000,
        },
      ],
    }),
    vertical: 'barbershop',
    // Andrés hace todo; Camila, solo cortes.
    staff: [{ name: 'Andrés' }, { name: 'Camila', serviceIndexes: [0] }],
    ...overrides,
  });

  async function openShop(overrides: object = {}): Promise<Shop> {
    const { token } = await registerOwner(app);
    const res = await http()
      .post('/businesses')
      .set(...auth(token))
      .send(shopBody(overrides))
      .expect(201);
    const { id, services } = res.body.data;
    const staff: Staff[] = (await http().get(`/staff/business/${id}`)).body
      .data;
    const service = (name: string) =>
      services.find((s: { name: string }) => s.name === name)?.id;
    return {
      id,
      token,
      cut: service('Corte'),
      brows: service('Cejas'),
      andres: staff[0]?.id,
      camila: staff[1]?.id,
    };
  }

  const sendCode = async (phone: string): Promise<string> =>
    (await http().post('/auth/phone/code').send({ phone }).expect(200)).body
      .data.testCode;

  const book = (customer: TestCustomer, body: object) =>
    http()
      .post('/bookings')
      .send({ ...customer, ...body });

  /** Reserva sin anticipo, comprobando el celular. */
  async function bookFree(body: object, customer = newCustomer()) {
    const code = await sendCode(customer.customerPhone);
    const res = await book(customer, { ...body, code }).expect(201);
    return res.body.data;
  }

  async function freeStarts(
    shop: Shop,
    serviceId: string,
    staffMemberId: string,
    day: string,
  ): Promise<string[]> {
    const res = await http()
      .get(`/agenda/${shop.id}/free`)
      .query({ from: day, days: 1, serviceId })
      .expect(200);
    const mine = res.body.data.find(
      (each: { staffMemberId: string }) => each.staffMemberId === staffMemberId,
    );
    return (mine?.turns ?? []).map((t: { startTime: string }) => t.startTime);
  }

  describe('registro', () => {
    it('nace publicada, con servicios, barberos en orden y sin anticipo', async () => {
      const shop = await openShop();
      const business = await http().get(`/businesses/${shop.id}`).expect(200);
      expect(business.body.data).toMatchObject({
        vertical: 'barbershop',
        status: 'active',
        depositPercentage: 0,
      });
      const staff = await http().get(`/staff/business/${shop.id}`).expect(200);
      expect(staff.body.data).toEqual([
        { id: shop.andres, name: 'Andrés', serviceIds: null, daysOff: [] },
        {
          id: shop.camila,
          name: 'Camila',
          serviceIds: [shop.cut],
          daysOff: [],
        },
      ]);
    });

    it.each([
      ['sin barberos', { staff: [] }],
      [
        'con un servicio que no existe',
        { staff: [{ name: 'Andrés', serviceIndexes: [7] }] },
      ],
      [
        'con un barbero que nunca trabaja',
        { staff: [{ name: 'Andrés', daysOff: [0, 1, 2, 3, 4, 5, 6] }] },
      ],
      ['de un tipo que aún no abre', { vertical: 'professional' }],
    ])('no se crea %s', async (_, overrides) => {
      const { token } = await registerOwner(app);
      await http()
        .post('/businesses')
        .set(...auth(token))
        .send(shopBody(overrides))
        .expect(400);
    });

    it('una cancha nace con anticipo y no lleva equipo', async () => {
      const { token } = await registerOwner(app);
      const create = (body: object) =>
        http()
          .post('/businesses')
          .set(...auth(token))
          .send(body);
      await create({ ...businessBody(), staff: [{ name: 'Ana' }] }).expect(400);
      const court = await create(businessBody()).expect(201);
      expect(court.body.data).toMatchObject({
        vertical: 'sports_field',
        depositPercentage: 30,
      });
    });
  });

  describe('horas libres', () => {
    it('ofrece cada media hora y también cuando se desocupa', async () => {
      const shop = await openShop();
      const nine = at(3, 9);
      const day = bogotaDay(nine);
      const before = await freeStarts(shop, shop.cut, shop.andres, day);
      expect(before[0]).toBe(nine);
      // La última cabe justo antes de cerrar.
      expect(before.at(-1)).toBe(at(3, 16.5));
      expect(before).toHaveLength(16);

      await bookFree({
        serviceIds: [shop.brows],
        staffMemberId: shop.andres,
        startTime: nine,
      });
      const after = await freeStarts(shop, shop.cut, shop.andres, day);
      expect(after.slice(0, 2)).toEqual([at(3, 9.25), at(3, 9.5)]);
      // La agenda de Camila no cambia.
      expect((await freeStarts(shop, shop.cut, shop.camila, day))[0]).toBe(
        nine,
      );
    });

    it('no ofrece a quien descansa ni a quien no hace el servicio', async () => {
      const nine = at(3, 9);
      const shop = await openShop({
        staff: [
          { name: 'Andrés', daysOff: [weekday(nine)] },
          { name: 'Camila', serviceIndexes: [0] },
        ],
      });
      const day = bogotaDay(nine);
      expect(await freeStarts(shop, shop.cut, shop.andres, day)).toEqual([]);
      expect(await freeStarts(shop, shop.brows, shop.camila, day)).toEqual([]);

      const customer = newCustomer();
      const code = await sendCode(customer.customerPhone);
      await book(customer, {
        serviceIds: [shop.cut],
        staffMemberId: shop.andres,
        startTime: nine,
        code,
      }).expect(400);
      await book(customer, {
        serviceIds: [shop.brows],
        staffMemberId: shop.camila,
        startTime: nine,
        code,
      }).expect(409);
    });

    it('en la lista anuncia horas del corte', async () => {
      const shop = await openShop();
      const res = await http().get('/agenda/next').expect(200);
      const mine = res.body.data.find(
        (each: { businessId: string }) => each.businessId === shop.id,
      );
      expect(mine).toMatchObject({ kind: 'haircut', serviceName: 'Corte' });
      expect(mine.turns.length).toBeGreaterThan(0);
      const starts = mine.turns.map((t: { startTime: string }) => t.startTime);
      // Dos barberos libres a la misma hora son una sola hora en la lista.
      expect(new Set(starts).size).toBe(starts.length);
    });

    it('dibuja la jornada hora por hora', async () => {
      const shop = await openShop();
      const outline = async () => {
        const res = await http().get('/agenda/next').expect(200);
        return res.body.data.find(
          (each: { businessId: string }) => each.businessId === shop.id,
        ) as {
          turns: { startTime: string }[];
          day: { startTime: string; hours: string[] };
        };
      };
      const { day, turns } = await outline();
      // Abre de 9 a 5: ocho horas.
      expect(day.hours).toHaveLength(8);
      const index = Math.floor(
        (Date.parse(turns[0].startTime) - Date.parse(day.startTime)) /
          3_600_000,
      );
      expect(day.hours[index]).toBe('free');
      expect(day.hours.slice(0, index)).not.toContain('free');

      // Con la última hora cerrada para todos, sale llena.
      const last = day.hours.length - 1;
      await http()
        .post(`/agenda/${shop.id}/close`)
        .set(...auth(shop.token))
        .send({
          startTime: minutesAfter(day.startTime, last * 60),
          endTime: minutesAfter(day.startTime, (last + 1) * 60),
        });
      const after = await outline();
      if (after.day.startTime === day.startTime && index < last) {
        expect(after.day.hours[last]).toBe('busy');
      }
    });
  });

  describe('reservar sin anticipo', () => {
    it('queda confirmada con el código, con sus avisos', async () => {
      const shop = await openShop();
      const customer = newCustomer();
      const body = {
        serviceIds: [shop.cut],
        staffMemberId: shop.andres,
        startTime: at(3, 10),
        totalCents: 2_500_000,
      };
      await book(customer, body).expect(400);
      const code = await sendCode(customer.customerPhone);
      const wrong = code === '000000' ? '111111' : '000000';
      await book(customer, { ...body, code: wrong }).expect(401);

      const booking = (await book(customer, { ...body, code }).expect(201)).body
        .data;
      expect(booking).toMatchObject({ status: 'confirmed', depositCents: 0 });

      const seen = await http().get(`/bookings/link/${booking.link}`);
      expect(seen.body.data).toMatchObject({
        staffName: 'Andrés',
        serviceName: 'Corte',
        businessVertical: 'barbershop',
        balanceCents: 2_500_000,
        canChange: true,
        canCancel: true,
      });
      const [{ count }] = await app
        .get(DataSource)
        .query(
          `SELECT count(*)::int AS count FROM notifications WHERE booking_id = $1 AND type = 'confirmation'`,
          [booking.id],
        );
      expect(count).toBe(3);
      // Cada código sirve una vez.
      await book(customer, { ...body, startTime: at(3, 12), code }).expect(401);
    });

    it('el intento fallido cuenta, y una hora ocupada no gasta el código', async () => {
      const shop = await openShop();
      const startTime = at(3, 10);
      await bookFree({
        serviceIds: [shop.cut],
        staffMemberId: shop.andres,
        startTime,
      });
      const customer = newCustomer();
      const code = await sendCode(customer.customerPhone);
      const body = { serviceIds: [shop.cut], staffMemberId: shop.andres, code };
      await book(customer, { ...body, startTime }).expect(409);
      await book(customer, { ...body, startTime: at(3, 11) }).expect(201);

      const other = newCustomer();
      const real = await sendCode(other.customerPhone);
      const wrong = real === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) {
        await book(other, {
          ...body,
          startTime: at(3, 12),
          code: wrong,
        }).expect(401);
      }
      await book(other, { ...body, startTime: at(3, 12), code: real }).expect(
        401,
      );
    });

    it('con "cualquiera" reparte a quien menos citas tiene', async () => {
      const shop = await openShop();
      await bookFree({
        serviceIds: [shop.cut],
        staffMemberId: shop.andres,
        startTime: at(3, 9),
      });
      const next = await bookFree({
        serviceIds: [shop.cut],
        startTime: at(3, 11),
      });
      expect(next.staffMemberId).toBe(shop.camila);
    });

    it('muchos a la vez: una sola cita por barbero y hora', async () => {
      const shop = await openShop();
      const startTime = at(4, 10);
      const customers = Array.from({ length: 8 }, () => newCustomer());
      const codes = await Promise.all(
        customers.map((c) => sendCode(c.customerPhone)),
      );
      const results = await Promise.all(
        customers.map((customer, i) =>
          book(customer, {
            serviceIds: [shop.cut],
            startTime,
            code: codes[i],
          }),
        ),
      );
      const booked = results.filter((r) => r.status === 201);
      expect(booked).toHaveLength(2);
      expect(results.filter((r) => r.status === 409)).toHaveLength(6);
      expect(new Set(booked.map((r) => r.body.data.staffMemberId)).size).toBe(
        2,
      );
    });

    it('dos servicios distintos no se cruzan con el mismo barbero', async () => {
      const shop = await openShop();
      await bookFree({
        serviceIds: [shop.cut],
        staffMemberId: shop.andres,
        startTime: at(3, 10),
      });
      const customer = newCustomer();
      const code = await sendCode(customer.customerPhone);
      await book(customer, {
        serviceIds: [shop.brows],
        staffMemberId: shop.andres,
        startTime: at(3, 10.25),
        code,
      }).expect(409);
    });

    it('un celular no pasa de 3 citas próximas en la misma barbería', async () => {
      const shop = await openShop();
      const customer = newCustomer();
      const code = await sendCode(customer.customerPhone);
      await app.get(DataSource).query(
        `INSERT INTO bookings (business_id, service_id, staff_member_id, customer_name, customer_phone, start_time, end_time, status, total_cents, deposit_cents)
         SELECT $1, $2, $3, 'x', $4, now() + n * interval '1 day', now() + n * interval '1 day' + interval '30 minutes', 'confirmed', 100, 0
         FROM generate_series(10, 12) n`,
        [shop.id, shop.cut, shop.andres, customer.customerPhone],
      );
      await book(customer, {
        serviceIds: [shop.cut],
        startTime: at(3, 10),
        code,
      }).expect(409);
    });
  });

  it('con anticipo queda pendiente hasta pagar, sin código', async () => {
    const shop = await openShop({ depositPercentage: 20 });
    const res = await book(newCustomer(), {
      serviceIds: [shop.cut],
      startTime: at(3, 10),
    }).expect(201);
    const booking = res.body.data;
    expect(booking).toMatchObject({ status: 'pending', depositCents: 500_000 });
    await simulatePayment(app, booking);
    const seen = await http().get(`/bookings/link/${booking.link}`);
    expect(seen.body.data.status).toBe('confirmed');
  });

  describe('cambiar y cancelar', () => {
    it('sin anticipo, el cliente cambia la hora con el mismo barbero y cancela gratis el mismo día', async () => {
      const shop = await openShop({
        openingHours: Array.from({ length: 7 }, () => ({
          open: 0,
          close: 1440,
        })),
      });
      const booking = await bookFree({
        serviceIds: [shop.cut],
        staffMemberId: shop.camila,
        startTime: at(3, 10),
      });
      const options = await http()
        .get(`/bookings/link/${booking.link}/move-options`)
        .query({ day: bogotaDay(at(3, 10)) })
        .expect(200);
      expect(
        new Set(
          options.body.data.map(
            (o: { staffMemberId: string }) => o.staffMemberId,
          ),
        ),
      ).toEqual(new Set([shop.camila]));

      // Menos de 24 horas antes también se puede: no hay anticipo que cuidar.
      const soon = new Date(
        (Math.ceil(Date.now() / 1_800_000) + 4) * 1_800_000,
      ).toISOString();
      const move = (startTime: string, extra: object = {}) =>
        http()
          .post(`/bookings/link/${booking.link}/reschedule`)
          .send({ serviceId: shop.cut, startTime, ...extra });
      const moved = await move(soon, { staffMemberId: shop.andres }).expect(
        201,
      );
      expect(moved.body.data.staffMemberId).toBe(shop.camila);
      await move(minutesAfter(soon, 60)).expect(201);
      await http()
        .post(`/bookings/link/${booking.link}/cancel`)
        .send({ refundCents: 0, keptCents: 0 })
        .expect(201);
    });

    it('el negocio pasa la cita a otro barbero a la misma hora, si está libre', async () => {
      const shop = await openShop();
      const startTime = at(3, 9.25);
      await bookFree({
        serviceIds: [shop.brows],
        staffMemberId: shop.andres,
        startTime: at(3, 9),
      });
      const booking = await bookFree({
        serviceIds: [shop.cut],
        staffMemberId: shop.andres,
        startTime,
      });
      await http()
        .patch(`/services/${shop.cut}`)
        .set(...auth(shop.token))
        .send({ priceCents: 9_000_000 })
        .expect(200);
      const pass = (staffMemberId: string) =>
        http()
          .post(`/bookings/${booking.id}/reschedule`)
          .set(...auth(shop.token))
          .send({ serviceId: shop.cut, startTime, staffMemberId });
      const moved = await pass(shop.camila).expect(201);
      expect(moved.body.data).toMatchObject({
        staffMemberId: shop.camila,
        startTime,
        // Ya le habían dicho un precio.
        totalCents: 2_500_000,
      });
      await bookFree({
        serviceIds: [shop.brows],
        staffMemberId: shop.andres,
        startTime,
      });
      await pass(shop.andres).expect(409);
    });
  });

  describe('panel', () => {
    const day = () => bogotaDay(at(3, 9));
    const board = async (shop: Shop) =>
      (
        await http()
          .get(`/agenda/${shop.id}`)
          .query({ day: day() })
          .set(...auth(shop.token))
          .expect(200)
      ).body.data;

    it('muestra una columna por barbero con sus ratos', async () => {
      const shop = await openShop();
      const manual = (body: object) =>
        http()
          .post(`/bookings/business/${shop.id}`)
          .set(...auth(shop.token))
          .send({ customerName: 'Luis', serviceId: shop.cut, ...body });
      await manual({ startTime: at(3, 10) }).expect(400);
      const booked = await manual({
        startTime: at(3, 10),
        staffMemberId: shop.andres,
      }).expect(201);
      expect(booked.body.data).toMatchObject({
        status: 'confirmed',
        byBusiness: true,
        staffMemberId: shop.andres,
      });

      await http()
        .post(`/agenda/${shop.id}/close`)
        .set(...auth(shop.token))
        .send({
          staffMemberId: shop.andres,
          startTime: at(3, 12),
          endTime: at(3, 13),
        })
        .expect(201);
      const { services, staff } = await board(shop);
      expect(services).toEqual([]);
      expect(staff.map((s: Staff) => s.name)).toEqual(['Andrés', 'Camila']);
      expect(staff[0].ranges).toEqual([
        { startTime: at(3, 9), endTime: at(3, 10), status: 'free' },
        { startTime: at(3, 10.5), endTime: at(3, 12), status: 'free' },
        { startTime: at(3, 12), endTime: at(3, 13), status: 'closed' },
        { startTime: at(3, 13), endTime: at(3, 17), status: 'free' },
      ]);
      expect(staff[1].ranges).toHaveLength(1);
      expect(
        await freeStarts(shop, shop.cut, shop.andres, day()),
      ).not.toContain(at(3, 12));

      await http()
        .post(`/agenda/${shop.id}/open`)
        .set(...auth(shop.token))
        .send({
          staffMemberId: shop.andres,
          startTime: at(3, 0),
          endTime: at(3, 24),
        })
        .expect(201);
      expect((await board(shop)).staff[0].ranges).toHaveLength(2);
    });

    it('cambia, agrega y quita barberos, y solo los suyos', async () => {
      const shop = await openShop();
      const other = await openShop();
      const patch = (token: string, body: object) =>
        http()
          .patch(`/staff/${shop.andres}`)
          .set(...auth(token))
          .send(body);
      await patch(other.token, { name: 'Ajeno' }).expect(403);
      await patch(shop.token, { serviceIds: [other.cut] }).expect(400);
      await patch(shop.token, { daysOff: [0], serviceIds: [shop.brows] })
        .expect(200)
        .expect((res) =>
          expect(res.body.data).toMatchObject({
            name: 'Andrés',
            daysOff: [0],
            serviceIds: [shop.brows],
          }),
        );
      await patch(shop.token, { serviceIds: null }).expect(200);
      await http()
        .post('/staff')
        .set(...auth(shop.token))
        .send({ businessId: shop.id, name: 'Julián' })
        .expect(201);

      const booking = await bookFree({
        serviceIds: [shop.cut],
        staffMemberId: shop.andres,
        startTime: at(3, 9),
      });
      const remove = () =>
        http()
          .delete(`/staff/${shop.andres}`)
          .set(...auth(shop.token));
      await remove().expect(409);
      await http()
        .post(`/bookings/${booking.id}/cancel-by-business`)
        .set(...auth(shop.token))
        .expect(201);
      await remove().expect(200);
      const left = await http().get(`/staff/business/${shop.id}`);
      expect(left.body.data.map((s: Staff) => s.name)).toEqual([
        'Camila',
        'Julián',
      ]);
      // Su nombre se conserva en lo que ya atendió.
      const seen = await http().get(`/bookings/link/${booking.link}`);
      expect(seen.body.data.staffName).toBe('Andrés');
    });
  });
});
