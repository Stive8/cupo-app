import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { Notification } from '../src/notifications/entities/notification.entity';
import { createTestApp } from './utils/test-app';
import {
  at,
  bogotaDay,
  createActiveBusiness,
  createBooking,
  registerAndLogin,
  simulatePayment,
  TEST_PASSWORD,
  TestUser,
  uniqueEmail,
} from './utils/fixtures';

const HOUR = 60 * 60 * 1000;
const DAY_PRICE = 9_000_000;
const NIGHT_PRICE = 12_000_000;

const plus = (iso: string, hours: number) =>
  new Date(Date.parse(iso) + hours * HOUR).toISOString();

describe('Business panel (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let owner: TestUser;
  let customer: TestUser;
  let businessId: string;
  let courts: { id: string; name: string }[];

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    db = app.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await app.close();
  });

  const api = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  beforeEach(async () => {
    [owner, customer] = await Promise.all([
      registerAndLogin(app, 'business_owner'),
      registerAndLogin(app, 'customer', {
        fullName: 'Ana Cliente',
        phone: '3109876543',
      }),
    ]);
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
        { ...court('Pádel'), kind: 'padel', durationMinutes: 90 },
      ],
    });
    const res = await api('get', `/services/business/${businessId}`);
    courts = res.body.data;
  });

  const reserve = (
    startTime: string,
    overrides: Record<string, unknown> = {},
    token = owner.token,
  ) =>
    api('post', `/bookings/business/${businessId}`, token).send({
      serviceId: courts[0].id,
      startTime,
      customerName: 'Andrés Gómez',
      ...overrides,
    });
  const reserved = async (
    startTime: string,
    overrides: Record<string, unknown> = {},
  ) => (await reserve(startTime, overrides).expect(201)).body.data;
  const dayView = async (day: string, token = owner.token) => {
    const [board, bookings] = await Promise.all([
      api('get', `/agenda/${businessId}?day=${day}`, token).expect(200),
      api('get', `/bookings/business/${businessId}?day=${day}`, token).expect(
        200,
      ),
    ]);
    return { board: board.body.data, bookings: bookings.body.data };
  };
  /** Como si el partido ya hubiera empezado hace una hora. */
  const start = (id: string) =>
    db.query(
      `UPDATE bookings SET start_time = now() - interval '1 hour', end_time = now() + interval '1 minute' WHERE id = $1`,
      [id],
    );
  const collect = (id: string, provider = 'cash', token = owner.token) =>
    api('post', `/payments/booking/${id}/collect`, token).send({ provider });
  const accounts = async (period = 'day') =>
    (
      await api(
        'get',
        `/accounts/${businessId}?period=${period}`,
        owner.token,
      ).expect(200)
    ).body.data;

  describe('agenda', () => {
    it('shows free turns with their price and hides the booked ones', async () => {
      const startTime = at(3, 17);
      const booking = await reserved(startTime, { turns: 2 });
      expect(booking).toMatchObject({
        status: 'confirmed',
        totalCents: DAY_PRICE + NIGHT_PRICE,
        endTime: plus(startTime, 2),
      });

      const { board, bookings } = await dayView(bogotaDay(startTime));
      expect(board.services).toHaveLength(3);
      const own = board.services[0].turns as {
        startTime: string;
        priceCents: number;
        status: string;
      }[];
      expect(own).toHaveLength(22);
      const priceAt = (hour: number) =>
        own.find((t) => t.startTime === at(3, hour))?.priceCents;
      expect(priceAt(16)).toBe(DAY_PRICE);
      expect(priceAt(17)).toBeUndefined();
      expect(priceAt(18)).toBeUndefined();
      expect(priceAt(19)).toBe(NIGHT_PRICE);
      expect(bookings).toMatchObject([
        {
          customer: { fullName: 'Andrés Gómez', phone: null },
          paidCents: 0,
          balanceCents: DAY_PRICE + NIGHT_PRICE,
        },
      ]);
    });

    it('does not let the app and the business take the same hour', async () => {
      const startTime = at(3, 10);
      await createBooking(app, customer.token, courts[0].id, startTime);
      await reserve(startTime).expect(409);
      await reserve(at(3, 9), { turns: 2 }).expect(409);
      await reserve(startTime, { serviceId: courts[1].id }).expect(201);
    });

    it('refuses hours outside the schedule, bad phones and too many turns', async () => {
      const startTime = at(3, 10);
      await reserve(plus(startTime, 0.5)).expect(400);
      await reserve(startTime, { customerPhone: '12345' }).expect(400);
      await reserve(startTime, { customerName: '  ' }).expect(400);
      await reserve(startTime, { turns: 4 }).expect(400);
      await reserve(at(3, 23), { turns: 2 }).expect(400);
      await reserve(at(-1, 10)).expect(409);
    });

    it('does not let a customer book months ahead', async () => {
      await api('post', '/bookings', customer.token)
        .send({ serviceId: courts[0].id, startTime: at(120, 10) })
        .expect(400);
    });

    it('closes the day, reopens one turn and keeps the bookings', async () => {
      const day = bogotaDay(at(4, 0));
      const booking = await reserved(at(4, 10));
      await api('post', `/agenda/${businessId}/close`, owner.token)
        .send({ startTime: at(4, 0), endTime: at(5, 0) })
        .expect(201);
      await reserve(at(4, 12)).expect(409);

      await api('post', `/agenda/${businessId}/open`, owner.token)
        .send({
          serviceId: courts[0].id,
          startTime: at(4, 12),
          endTime: at(4, 13),
        })
        .expect(201);
      const { board, bookings } = await dayView(day);
      const open = (i: number) =>
        board.services[i].turns
          .filter((t: { status: string }) => t.status === 'free')
          .map((t: { startTime: string }) => t.startTime);
      expect(open(0)).toEqual([at(4, 12)]);
      expect(open(1)).toEqual([]);
      expect(bookings.map((b: { id: string }) => b.id)).toEqual([booking.id]);
      await reserve(at(4, 12)).expect(201);
      await reserve(at(4, 13)).expect(409);

      const free = await api(
        'get',
        `/agenda/${businessId}/free?from=${day}&days=1`,
      ).expect(200);
      expect(
        free.body.data.every((s: { turns: [] }) => s.turns.length === 0),
      ).toBe(true);
    });

    it('applies a new duration and price to free turns only', async () => {
      const booking = await reserved(at(3, 10));
      await api('patch', `/services/${courts[0].id}`, owner.token)
        .send({ durationMinutes: 90, priceCents: 5_000_000 })
        .expect(200);
      const { board, bookings } = await dayView(bogotaDay(at(3, 10)));
      expect(bookings).toMatchObject([
        { id: booking.id, startTime: at(3, 10), totalCents: DAY_PRICE },
      ]);
      const starts = board.services[0].turns.map(
        (t: { startTime: string }) => t.startTime,
      );
      expect(starts).toContain(at(3, 7.5));
      expect(starts).toContain(at(3, 12));
      expect(starts).not.toContain(at(3, 9));
      expect(starts).not.toContain(at(3, 10.5));
    });

    it('reminds by WhatsApp only people who left their phone', async () => {
      const withPhone = await reserved(at(3, 10), {
        customerPhone: '300 123 4567',
      });
      const without = await reserved(at(3, 11));
      const of = (bookingId: string) =>
        db.manager.findBy(Notification, { bookingId });
      expect(await of(without.id)).toEqual([]);
      const rows = await of(withPhone.id);
      expect(rows.map((n) => n.type).sort()).toEqual([
        'reminder_1h',
        'reminder_24h',
      ]);
      expect(rows.every((n) => n.channel === 'whatsapp' && !n.userId)).toBe(
        true,
      );
    });
  });

  describe('changing a booking', () => {
    it('moves to another hour or court with the new price and reminders', async () => {
      const booking = await createBooking(
        app,
        customer.token,
        courts[0].id,
        at(3, 10),
      );
      const path = `/bookings/${booking.id}/reschedule`;
      const target = { serviceId: courts[1].id, startTime: at(5, 19) };
      await api('post', path, owner.token).send(target).expect(409);
      await simulatePayment(app, customer.token, booking.id);
      const moved = await api('post', path, owner.token)
        .send(target)
        .expect(201);
      expect(moved.body.data).toMatchObject({
        ...target,
        endTime: at(5, 20),
        totalCents: NIGHT_PRICE,
      });
      await reserve(at(3, 10)).expect(201);

      const rows = await db.manager.findBy(Notification, {
        bookingId: booking.id,
        status: 'pending' as never,
      });
      expect(rows.filter((n) => n.type === 'rescheduled')).toHaveLength(2);
      const reminders = rows.filter((n) => n.type === 'reminder_24h');
      expect(reminders.map((n) => n.scheduledAt.toISOString())).toEqual([
        at(4, 19),
        at(4, 19),
      ]);
    });

    it('offers hours where the whole booking fits, even over itself', async () => {
      const booking = await reserved(at(3, 10), { turns: 2 });
      await reserve(at(3, 13)).expect(201);
      const res = await api(
        'get',
        `/bookings/${booking.id}/move-options?day=${bogotaDay(at(3, 0))}`,
        owner.token,
      ).expect(200);
      const options = res.body.data as {
        serviceId: string;
        startTime: string;
        totalCents: number;
      }[];
      const own = options
        .filter((o) => o.serviceId === courts[0].id)
        .map((o) => o.startTime);
      expect(own).toContain(at(3, 11));
      expect(own).toContain(at(3, 9));
      expect(own).not.toContain(at(3, 10));
      expect(own).not.toContain(at(3, 12));
      expect(own).not.toContain(at(3, 23));
      // Dos horas no cuadran con turnos de hora y media.
      expect(options.some((o) => o.serviceId === courts[2].id)).toBe(false);

      await api('post', `/bookings/${booking.id}/reschedule`, owner.token)
        .send({ serviceId: courts[0].id, startTime: at(3, 11) })
        .expect(201);
      await api('post', `/bookings/${booking.id}/reschedule`, owner.token)
        .send({ serviceId: courts[0].id, startTime: at(3, 12) })
        .expect(409);
    });

    it('marks and unmarks a no-show, which stops the collection', async () => {
      const booking = await reserved(at(3, 10));
      const noShow = (value: boolean) =>
        api('post', `/bookings/${booking.id}/no-show`, owner.token).send({
          noShow: value,
        });
      await noShow(true).expect(409);
      await start(booking.id);
      const tasks = async () =>
        (
          await api(
            'get',
            `/bookings/business/${businessId}/tasks`,
            owner.token,
          )
        ).body.data.collect;
      expect(await tasks()).toHaveLength(1);
      await noShow(true).expect(201);
      expect(await tasks()).toEqual([]);
      await noShow(false).expect(201);
      expect(await tasks()).toHaveLength(1);
    });
  });

  describe('money', () => {
    it('collects the rest once and can undo it', async () => {
      const booking = await createBooking(
        app,
        customer.token,
        courts[0].id,
        at(3, 10),
      );
      await collect(booking.id).expect(409);
      await simulatePayment(app, customer.token, booking.id);

      const results = await Promise.all([
        collect(booking.id),
        collect(booking.id, 'transfer'),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      const payment = results.find((r) => r.status === 201)!.body.data;
      expect(payment.amountCents).toBe(
        booking.totalCents - booking.depositCents,
      );

      const view = async () =>
        (await dayView(bogotaDay(at(3, 10)))).bookings[0];
      expect(await view()).toMatchObject({
        paidCents: booking.totalCents,
        balanceCents: 0,
      });
      await api('delete', `/payments/${payment.id}`, customer.token).expect(
        403,
      );
      await api('delete', `/payments/${payment.id}`, owner.token).expect(200);
      await api('delete', `/payments/${payment.id}`, owner.token).expect(404);
      expect(await view()).toMatchObject({
        paidCents: booking.depositCents,
        balanceCents: booking.totalCents - booking.depositCents,
      });
      await collect(booking.id, 'wompi').expect(400);
    });

    it('never lets the business delete an online payment', async () => {
      const booking = await createBooking(
        app,
        customer.token,
        courts[0].id,
        at(3, 10),
      );
      await simulatePayment(app, customer.token, booking.id);
      const payment = await api(
        'get',
        `/payments/booking/${booking.id}`,
        owner.token,
      );
      await api(
        'delete',
        `/payments/${payment.body.data.id}`,
        owner.token,
      ).expect(404);
    });

    it('adds up income, refunds and expenses', async () => {
      const online = await createBooking(
        app,
        customer.token,
        courts[0].id,
        at(3, 10),
      );
      await simulatePayment(app, customer.token, online.id);
      const cash = await reserved(at(3, 11));
      const transfer = await reserved(at(3, 12));
      await collect(cash.id).expect(201);
      await collect(transfer.id, 'transfer').expect(201);
      const expense = await api(
        'post',
        `/accounts/${businessId}/expenses`,
        owner.token,
      )
        .send({ amountCents: 1_000_000, category: 'maintenance' })
        .expect(201);
      await api('post', `/accounts/${businessId}/expenses`, owner.token)
        .send({ amountCents: 0, category: 'maintenance' })
        .expect(400);

      const income = online.depositCents + 2 * DAY_PRICE;
      expect(await accounts()).toMatchObject({
        inCents: income,
        outCents: 1_000_000,
        byProvider: {
          cash: DAY_PRICE,
          transfer: DAY_PRICE,
          wompi: online.depositCents,
        },
      });

      await api(
        'delete',
        `/accounts/expenses/${expense.body.data.id}`,
        owner.token,
      ).expect(200);
      await api(
        'post',
        `/bookings/${online.id}/cancel-by-business`,
        owner.token,
      ).expect(201);
      expect((await accounts()).outCents).toBe(0);
      const refund = `/payments/booking/${online.id}/refunded`;
      await api('post', refund, owner.token).expect(201);
      expect(await accounts('month')).toMatchObject({
        inCents: income,
        outCents: online.depositCents,
        days: [{ inCents: income, outCents: online.depositCents }],
        movements: [],
      });
      await api('delete', refund, owner.token).expect(200);
      expect((await accounts('week')).outCents).toBe(0);
    });
  });

  describe('customers', () => {
    it('come from the bookings, matched by phone', async () => {
      const online = await createBooking(
        app,
        customer.token,
        courts[0].id,
        at(3, 10),
      );
      await simulatePayment(app, customer.token, online.id);
      await reserve(at(4, 10), {
        customerName: 'Ana C.',
        customerPhone: '310 987 6543',
      }).expect(201);
      await reserve(at(4, 11), { customerName: 'julián ríos' }).expect(201);
      await reserve(at(4, 12), { customerName: 'Julián Ríos' }).expect(201);
      const cancelled = await reserved(at(4, 13), { customerName: 'Nadie' });
      await api(
        'post',
        `/bookings/${cancelled.id}/cancel-by-business`,
        owner.token,
      ).expect(201);

      const res = await api(
        'get',
        `/bookings/business/${businessId}/customers`,
        owner.token,
      ).expect(200);
      expect(res.body.data).toMatchObject([
        {
          fullName: 'Ana C.',
          phone: '+573109876543',
          bookings: 2,
          noShows: 0,
          next: { id: online.id },
        },
        { fullName: 'Julián Ríos', phone: null, bookings: 2 },
      ]);
    });
  });

  describe('staff access', () => {
    const invite = async () =>
      (
        await api('post', `/team/business/${businessId}`, owner.token)
          .send({ name: 'Kevin' })
          .expect(201)
      ).body.data as { id: string; token: string };
    const accept = (token: string, email: string, password = TEST_PASSWORD) =>
      api('post', `/team/invitations/${token}/accept`).send({
        email,
        password,
      });

    it('runs the agenda but never sees the accounts or the team', async () => {
      const { id, token } = await invite();
      const info = await api('get', `/team/invitations/${token}`).expect(200);
      expect(info.body.data).toEqual({
        name: 'Kevin',
        businessName: 'Cancha de prueba',
      });
      const joined = await accept(token, uniqueEmail('staff')).expect(201);
      expect(joined.body.data.user.role).toBe('business_staff');
      const staff = joined.body.data.accessToken as string;
      await accept(token, uniqueEmail('staff')).expect(404);

      const mine = await api('get', '/businesses/me', staff).expect(200);
      expect(mine.body.data).toMatchObject([
        { id: businessId, isOwner: false },
      ]);

      const booking = (await reserve(at(3, 10), {}, staff).expect(201)).body
        .data;
      await dayView(bogotaDay(at(3, 10)), staff);
      await collect(booking.id, 'cash', staff).expect(201);
      await api(
        'get',
        `/bookings/business/${businessId}/customers`,
        staff,
      ).expect(200);

      await api('get', `/accounts/${businessId}?period=day`, staff).expect(403);
      await api('post', `/accounts/${businessId}/expenses`, staff)
        .send({ amountCents: 1000, category: 'other' })
        .expect(403);
      await api('get', `/team/business/${businessId}`, staff).expect(403);
      await api('delete', `/businesses/${businessId}`, staff).expect(403);

      const team = await api(
        'get',
        `/team/business/${businessId}`,
        owner.token,
      );
      expect(team.body.data).toMatchObject([{ id, name: 'Kevin' }]);
      expect(JSON.stringify(team.body)).not.toContain('Hash');

      await api('delete', `/team/${id}`, owner.token).expect(200);
      await api('get', `/agenda/${businessId}?day=2027-01-04`, staff).expect(
        403,
      );
      expect((await api('get', '/businesses/me', staff)).body.data).toEqual([]);
    });

    it('cannot touch other businesses, and strangers cannot invite', async () => {
      const { token } = await invite();
      const staff = (await accept(token, uniqueEmail('staff'))).body.data
        .accessToken as string;
      const other = await registerAndLogin(app, 'business_owner');
      const otherId = await createActiveBusiness(app, other.token);
      await api('get', `/agenda/${otherId}?day=2027-01-04`, staff).expect(403);
      await api('post', `/team/business/${businessId}`, other.token)
        .send({ name: 'Intruso' })
        .expect(403);
    });

    it('protects existing accounts and lets the same person run two businesses', async () => {
      const first = await invite();
      await accept(first.token, customer.email).expect(409);
      const email = uniqueEmail('staff');
      await accept(first.token, email).expect(201);

      const second = await createActiveBusiness(app, owner.token);
      const again = await api('post', `/team/business/${second}`, owner.token)
        .send({ name: 'Kevin' })
        .expect(201);
      const { token } = again.body.data;
      await accept(token, email, 'otra-clave-123').expect(401);
      const joined = await accept(token, email).expect(201);
      const mine = await api(
        'get',
        '/businesses/me',
        joined.body.data.accessToken,
      );
      expect(mine.body.data).toHaveLength(2);
    });

    it('expires invitations', async () => {
      const { id, token } = await invite();
      await db.query(
        `UPDATE business_members SET invite_expires_at = now() WHERE id = $1`,
        [id],
      );
      await accept(token, uniqueEmail('staff')).expect(404);
    });

    it('cannot self-register as staff', async () => {
      await api('post', '/auth/register')
        .send({
          email: uniqueEmail('x'),
          password: TEST_PASSWORD,
          fullName: 'X',
          role: 'business_staff',
        })
        .expect(400);
    });
  });

  describe('photos', () => {
    const PNG = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );

    it('stores the photo of a court and serves it', async () => {
      const path = `/services/${courts[0].id}/photo`;
      await api('get', path).expect(404);
      await api('post', path, owner.token)
        .attach('photo', Buffer.from('<svg onload=alert(1)>'), {
          filename: 'x.png',
          contentType: 'image/png',
        })
        .expect(400);
      await api('post', path, owner.token)
        .attach('photo', PNG, 'cancha.png')
        .expect(201);
      const res = await api('get', path).expect(200);
      expect(res.headers['content-type']).toBe('image/png');
      expect(PNG.equals(res.body)).toBe(true);
      await api('post', path, owner.token)
        .attach('photo', Buffer.alloc(4 * 1024 * 1024), 'x.png')
        .expect(413);
      const stranger = await registerAndLogin(app, 'business_owner');
      await api('post', path, stranger.token)
        .attach('photo', PNG, 'cancha.png')
        .expect(403);
    });
  });
});
