import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { Booking } from '../src/bookings/entities/booking.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { createTestApp } from './utils/test-app';
import {
  at,
  bogotaDay,
  createActiveBusiness,
  createBooking,
  loginByPhone,
  newCustomer,
  registerOwner,
  simulatePayment,
  TestBooking,
  TestCustomer,
  TestUser,
  turnIn,
} from './utils/fixtures';

const DAY_PRICE = 9_000_000;
const NIGHT_PRICE = 12_000_000;

describe('Booking without an account (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let owner: TestUser;
  let customer: TestCustomer;
  let businessId: string;
  /** Dos canchas iguales de fútbol 5 y una de pádel. */
  let courts: { id: string; name: string }[];

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    db = app.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    owner = await registerOwner(app);
    customer = newCustomer({ customerName: 'Ana Cliente' });
    const court = (name: string) => ({
      name,
      kind: 'football_5',
      durationMinutes: 60,
      priceCents: DAY_PRICE,
      nightPriceCents: NIGHT_PRICE,
    });
    businessId = await createActiveBusiness(app, owner.token, {
      nightStartsAt: 18 * 60,
      services: [
        court('Cancha 1'),
        court('Cancha 2'),
        { ...court('Pádel'), kind: 'padel' },
      ],
    });
    const res = await api('get', `/services/business/${businessId}`);
    courts = res.body.data;
  });

  const api = (method: 'get' | 'post', path: string, token?: string) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const equalCourts = () => [courts[0].id, courts[1].id];
  const reserve = (startTime: string, body: object = {}) =>
    api('post', '/bookings').send({
      ...customer,
      serviceIds: equalCourts(),
      startTime,
      ...body,
    });
  const paid = async (startTime: string): Promise<TestBooking> => {
    const booking = await createBooking(app, customer, courts[0].id, startTime);
    await simulatePayment(app, booking);
    return booking;
  };
  const view = async (link: string) =>
    (await api('get', `/bookings/link/${link}`).expect(200)).body.data;
  const cancel = (
    { link }: { link: string },
    refundCents: number,
    keptCents = 0,
  ) =>
    api('post', `/bookings/link/${link}/cancel`).send({
      refundCents,
      keptCents,
    });
  const notificationsOf = (bookingId: string) =>
    db.manager.findBy(Notification, { bookingId });

  describe('booking', () => {
    it('needs a name and a mobile number, nothing else', async () => {
      const startTime = at(3, 10);
      await reserve(startTime, { customerName: ' ' }).expect(400);
      await reserve(startTime, { customerPhone: '601 555 1234' }).expect(400);
      await reserve(startTime, { serviceIds: [] }).expect(400);
      const res = await reserve(startTime, {
        customerPhone: '300 123 4567',
      }).expect(201);
      expect(res.body.data).toMatchObject({
        status: 'pending',
        customerPhone: '+573001234567',
        depositCents: 2_700_000,
      });
      expect(await view(res.body.data.link)).toMatchObject({
        id: res.body.data.id,
        canCancel: true,
        canChange: false,
        cancelRefundCents: 0,
      });
    });

    it('lets a business owner book too', async () => {
      const { phone, startTime } = {
        phone: newCustomer().customerPhone,
        startTime: at(3, 10),
      };
      await api('post', '/bookings', owner.token)
        .send({
          customerName: 'Dueño',
          customerPhone: phone,
          serviceIds: equalCourts(),
          startTime,
        })
        .expect(201);
    });

    it('assigns a free court among equal ones until they run out', async () => {
      const startTime = at(3, 10);
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          reserve(startTime, { ...newCustomer() }),
        ),
      );
      const created = results.filter((r) => r.status === 201);
      expect(results.filter((r) => r.status === 409)).toHaveLength(4);
      expect(created.map((r) => r.body.data.serviceId).sort()).toEqual(
        equalCourts().sort(),
      );
    });

    it('refuses courts of two businesses in the same booking', async () => {
      const otherId = await createActiveBusiness(app, owner.token);
      const others = await api('get', `/services/business/${otherId}`);
      const startTime = at(3, 10);
      // Con la primera ocupada, seguiría con la del otro negocio.
      const serviceIds = [courts[0].id, others.body.data[0].id].sort();
      const [first] = serviceIds;
      await createBooking(app, newCustomer(), first, startTime);
      await reserve(startTime, { serviceIds }).expect(({ status }) => {
        expect([400, 409]).toContain(status);
      });
      expect(await db.manager.countBy(Booking, { businessId })).toBeLessThan(2);
    });

    it('keeps the limit of unpaid bookings under simultaneous requests', async () => {
      const results = await Promise.all(
        [8, 9, 10, 11, 12, 13].map((hour) => reserve(at(3, hour))),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    });
  });

  describe('private link', () => {
    it('opens only its own booking', async () => {
      const [mine, other] = [
        await createBooking(app, customer, courts[0].id, at(3, 10)),
        await createBooking(app, newCustomer(), courts[0].id, at(3, 11)),
      ];
      const forged = [
        mine.link.slice(0, 22) + other.link.slice(22),
        mine.link.slice(0, -1),
        `${mine.link}A`,
        'x',
      ];
      for (const link of forged) {
        await api('get', `/bookings/link/${link}`).expect(404);
        await cancel({ link }, 0).expect(404);
        await api('post', `/payments/link/${link}/simulate`)
          .send({ outcome: 'approved' })
          .expect(404);
      }
      expect((await view(mine.link)).status).toBe('pending');
    });

    it('does not exist for what the business set aside by hand', async () => {
      const res = await api(
        'post',
        `/bookings/business/${businessId}`,
        owner.token,
      )
        .send({
          serviceId: courts[0].id,
          startTime: at(3, 10),
          customerName: 'Luis',
          customerPhone: customer.customerPhone,
        })
        .expect(201);
      expect(res.body.data.link).toBeUndefined();
      const { token } = await loginByPhone(app, customer.customerPhone);
      const mine = await api('get', '/bookings/me', token).expect(200);
      expect(mine.body.data).toEqual([]);
    });

    it('changes when the phone is corrected, and the old one stops working', async () => {
      const booking = await paid(at(3, 10));
      const phone = newCustomer().customerPhone;
      const path = (link: string) => `/bookings/link/${link}/phone`;
      await api('post', path(booking.link))
        .send({ customerPhone: '123' })
        .expect(400);
      const res = await api('post', path(booking.link))
        .send({ customerPhone: phone })
        .expect(201);
      await api('get', `/bookings/link/${booking.link}`).expect(404);
      expect((await view(res.body.data.link)).customer.phone).toBe(phone);
      const sent = (await notificationsOf(booking.id)).filter(
        (n) => n.type === 'confirmation' && n.userId === null,
      );
      expect(sent).toHaveLength(2);
    });
  });

  describe('cancelling', () => {
    it('gives the deposit back with more than 24 hours', async () => {
      const booking = await paid(at(3, 10));
      expect((await view(booking.link)).cancelRefundCents).toBe(
        booking.depositCents,
      );
      await cancel(booking, booking.depositCents).expect(201);
      expect(await view(booking.link)).toMatchObject({
        status: 'cancelled',
        refundCents: booking.depositCents,
        canCancel: false,
      });
    });

    it('lets the business keep the deposit with less than 24 hours', async () => {
      const startTime = turnIn(2);
      const booking = await paid(startTime);
      // La pantalla prometía la devolución, pero el plazo ya pasó.
      await cancel(booking, booking.depositCents).expect(409);
      expect((await view(booking.link)).status).toBe('confirmed');
      await cancel(booking, 0, booking.depositCents).expect(201);
      expect(await view(booking.link)).toMatchObject({
        status: 'cancelled',
        paidCents: booking.depositCents,
        refundCents: 0,
      });
      const tasks = await api(
        'get',
        `/bookings/business/${businessId}/tasks`,
        owner.token,
      );
      expect(tasks.body.data.refund).toEqual([]);
      // La hora queda libre para otra persona.
      await createBooking(app, newCustomer(), courts[0].id, startTime);
    });

    it('is not possible once it started', async () => {
      const booking = await paid(at(3, 10));
      await db.query(
        `UPDATE bookings SET start_time = now() - interval '1 minute', end_time = now() + interval '1 hour' WHERE id = $1`,
        [booking.id],
      );
      expect((await view(booking.link)).canCancel).toBe(false);
      await cancel(booking, 0).expect(409);
    });
  });

  describe('changing the hour', () => {
    const options = async (link: string, day: string) =>
      (
        await api(
          'get',
          `/bookings/link/${link}/move-options?day=${day}`,
        ).expect(200)
      ).body.data as { serviceId: string; startTime: string }[];
    const move = (
      { link }: { link: string },
      serviceId: string,
      startTime: string,
    ) =>
      api('post', `/bookings/link/${link}/reschedule`).send({
        serviceId,
        startTime,
      });

    it('offers each hour once, on equal courts, and tells the business', async () => {
      const booking = await paid(at(3, 10));
      await createBooking(app, newCustomer(), courts[0].id, at(4, 9));
      const list = await options(booking.link, bogotaDay(at(4, 0)));
      expect(list).toHaveLength(24);
      const at9 = list.find((o) => o.startTime === at(4, 9));
      expect(at9?.serviceId).toBe(courts[1].id);
      expect(list.every((o) => o.serviceId !== courts[2].id)).toBe(true);

      await move(booking, courts[2].id, at(4, 19)).expect(409);
      await move(booking, courts[0].id, at(120, 19)).expect(400);
      await move(booking, courts[0].id, at(4, 19)).expect(201);
      expect(await view(booking.link)).toMatchObject({
        startTime: at(4, 19),
        totalCents: NIGHT_PRICE,
        balanceCents: NIGHT_PRICE - booking.depositCents,
      });
      const told = (await notificationsOf(booking.id)).filter(
        (n) => n.type === 'rescheduled',
      );
      expect(told.map((n) => n.userId).sort()).toEqual(
        [owner.userId, owner.userId, null].sort(),
      );
    });

    it('closes 24 hours before, so nobody escapes the cancellation rule', async () => {
      const booking = await paid(turnIn(2));
      expect((await view(booking.link)).canChange).toBe(false);
      await move(booking, courts[0].id, at(5, 10)).expect(409);
    });
  });

  describe('entering with the phone', () => {
    const sendCode = (phone: string) =>
      api('post', '/auth/phone/code').send({ phone });
    const verify = (phone: string, code: string) =>
      api('post', '/auth/phone/verify').send({ phone, code });
    const codeFor = async (phone: string) =>
      (await sendCode(phone).expect(200)).body.data.testCode as string;
    const age = (phone: string, minutes: number) =>
      db.query(
        `UPDATE phone_codes SET created_at = created_at - $2 * interval '1 minute', expires_at = expires_at - $2 * interval '1 minute' WHERE phone = $1`,
        [phone, minutes],
      );
    const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

    it('shows the bookings of that phone, with their links', async () => {
      const booking = await createBooking(
        app,
        customer,
        courts[0].id,
        at(3, 10),
      );
      await createBooking(app, newCustomer(), courts[0].id, at(3, 11));
      const first = await loginByPhone(app, customer.customerPhone);
      await age(customer.customerPhone, 1);
      const again = await loginByPhone(app, customer.customerPhone);
      expect(again.userId).toBe(first.userId);
      const res = await api('get', '/bookings/me', again.token).expect(200);
      expect(res.body.data).toMatchObject([
        { id: booking.id, link: booking.link },
      ]);
    });

    it('does not trust a phone that was only typed in an account', async () => {
      const phone = newCustomer().customerPhone;
      const account = await registerOwner(app, { phone });
      const { userId } = await loginByPhone(app, phone);
      expect(userId).not.toBe(account.userId);
    });

    it('accepts each code once and only the last one', async () => {
      const phone = customer.customerPhone;
      const old = await codeFor(phone);
      await sendCode(phone).expect(429);
      await age(phone, 1);
      const code = await codeFor(phone);
      if (old !== code) await verify(phone, old).expect(401);
      await verify(phone, code).expect(200);
      await verify(phone, code).expect(401);
    });

    it('expires, and stops accepting after 5 mistakes', async () => {
      const phone = customer.customerPhone;
      const late = await codeFor(phone);
      await age(phone, 11);
      await verify(phone, late).expect(401);

      const code = await codeFor(phone);
      // A la vez, para que nadie gane intentos extra.
      await Promise.all(
        Array.from({ length: 5 }, () => verify(phone, wrong(code)).expect(401)),
      );
      await verify(phone, code).expect(401);
    });

    it('limits how many codes a phone receives per hour', async () => {
      const phone = customer.customerPhone;
      for (let i = 0; i < 5; i++) {
        await codeFor(phone);
        await age(phone, 1);
      }
      await sendCode(phone).expect(429);
    });
  });

  it('lists the next free hours of each business', async () => {
    const next = async () => {
      const res = await api('get', '/agenda/next?cityCode=11001').expect(200);
      return res.body.data.find(
        (each: { businessId: string }) => each.businessId === businessId,
      ) as {
        kind: string;
        turns: { serviceId: string; startTime: string }[];
      };
    };
    const { kind, turns } = await next();
    expect(kind).toBe('football_5');
    expect(turns.length).toBeGreaterThan(0);
    const [{ startTime, serviceId }] = turns;
    // Si se ocupa esa cancha, la hora sigue saliendo por la otra igual.
    await createBooking(app, newCustomer(), serviceId, startTime);
    const [first] = (await next()).turns;
    expect(first.startTime).toBe(startTime);
    expect(first.serviceId).not.toBe(serviceId);
  });
});
