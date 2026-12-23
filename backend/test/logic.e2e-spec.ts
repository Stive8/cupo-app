import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { BookingsService } from '../src/bookings/bookings.service';
import { Booking } from '../src/bookings/entities/booking.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { createTestApp } from './utils/test-app';
import {
  at,
  bogotaDay,
  createActiveBusiness,
  createBooking,
  createService,
  registerAndLogin,
  simulatePayment,
  TEST_PASSWORD,
  TestUser,
  turnIn,
  uniqueEmail,
} from './utils/fixtures';
import { buildWompiEvent } from './utils/wompi';

const HOUR = 60 * 60 * 1000;

describe('Booking logic (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let owner: TestUser;
  let customer: TestUser;
  let other: TestUser;
  let businessId: string;
  let serviceId: string;
  let nextHour: number;

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    db = app.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    [owner, customer, other] = await Promise.all([
      registerAndLogin(app, 'business_owner', { phone: '300 123 4567' }),
      registerAndLogin(app, 'customer', {
        fullName: 'Ana Cliente',
        phone: '3109876543',
      }),
      registerAndLogin(app, 'customer'),
    ]);
    businessId = await createActiveBusiness(app, owner.token);
    serviceId = await createService(app, owner.token, businessId);
    nextHour = 72;
  });

  const api = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  /** Cada llamada da una hora distinta, para que las pruebas no se estorben. */
  const newTurn = (hours?: number) => {
    if (hours === undefined) nextHour += 2;
    return turnIn(hours ?? nextHour);
  };
  const isFree = async (startTime: string) => {
    const res = await api(
      'get',
      `/agenda/${businessId}/free?from=${bogotaDay(startTime)}&days=2`,
    ).expect(200);
    return res.body.data
      .find((s: { serviceId: string }) => s.serviceId === serviceId)
      .turns.some((t: { startTime: string }) => t.startTime === startTime);
  };
  const book = (token: string, startTime: string) =>
    createBooking(app, token, serviceId, startTime);
  /** Mueve la reserva al pasado, como si ya se hubiera jugado. */
  const moveBack = (id: string, hours: number) =>
    db.query(
      `UPDATE bookings SET start_time = now() - $2 * interval '1 hour', end_time = now() - ($2 - 1) * interval '1 hour' WHERE id = $1`,
      [id, hours],
    );

  const bookingOf = (id: string) => db.manager.findOneByOrFail(Booking, { id });
  const ageBooking = (id: string, minutes: number) =>
    db.manager.update(
      Booking,
      { id },
      { createdAt: new Date(Date.now() - minutes * 60_000) },
    );

  const startPayment = async (token: string, bookingId: string) => {
    const res = await api('post', '/payments', token)
      .send({ bookingId })
      .expect(201);
    return res.body.data as { reference: string; amountCents: number };
  };
  const sendWebhook = (
    payment: { reference: string; amountCents: number },
    status: 'APPROVED' | 'DECLINED' | 'VOIDED',
    transactionId?: string,
  ) =>
    api('post', '/payments/webhook').send(
      buildWompiEvent({
        ...payment,
        status,
        transactionId: transactionId ?? `t-${payment.reference}`,
      }),
    );

  describe('concurrency', () => {
    it('accepts a single booking out of 10 simultaneous ones', async () => {
      const startTime = newTurn();
      const results = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          api('post', '/bookings', i % 2 ? customer.token : other.token).send({
            serviceId,
            startTime,
          }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    });

    it('never closes a turn and books it at the same time', async () => {
      for (let i = 0; i < 6; i++) {
        const startTime = newTurn();
        const user = await registerAndLogin(app, 'customer');
        const endTime = new Date(Date.parse(startTime) + HOUR).toISOString();
        await Promise.all([
          api('post', '/bookings', user.token).send({ serviceId, startTime }),
          api('post', `/agenda/${businessId}/close`, owner.token).send({
            startTime,
            endTime,
          }),
        ]);
        // Gane quien gane, nadie más puede tomar la hora.
        await api('post', '/bookings', other.token)
          .send({ serviceId, startTime })
          .expect(409);
      }
    });

    it('cancels once when the same booking is cancelled several times', async () => {
      const startTime = newTurn();
      const booking = await book(customer.token, startTime);
      const results = await Promise.all(
        [1, 2, 3, 4].map(() =>
          api('post', `/bookings/${booking.id}/cancel`, customer.token),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(await isFree(startTime)).toBe(true);
    });

    it('creates one payment when the pay page is opened several times at once', async () => {
      const booking = await book(customer.token, newTurn());
      const payments = await Promise.all(
        [1, 2, 3, 4].map(() => startPayment(customer.token, booking.id)),
      );
      expect(new Set(payments.map((p) => p.reference)).size).toBe(1);
    });

    it('accepts one of several overlapping bookings of different length', async () => {
      const first = at(4, 10);
      const second = at(4, 11);
      const users = await Promise.all(
        [1, 2, 3, 4].map(() => registerAndLogin(app, 'customer')),
      );
      const results = await Promise.all(
        users.map((user, i) =>
          api('post', '/bookings', user.token).send(
            i % 2
              ? { serviceId, startTime: first, turns: 2 }
              : { serviceId, startTime: second, turns: 1 + i },
          ),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    });

    it('the database itself refuses two active bookings at the same time', async () => {
      const booking = await book(customer.token, newTurn());
      await expect(
        db.query(
          `INSERT INTO bookings (business_id, service_id, status, total_cents, deposit_cents, start_time, end_time)
           SELECT business_id, service_id, 'confirmed', 1, 0, start_time + interval '30 min', end_time FROM bookings WHERE id = $1`,
          [booking.id],
        ),
      ).rejects.toThrow('EX_bookings_no_overlap');
    });

    it('survives booking, cancelling and paying at the same time', async () => {
      for (let i = 0; i < 5; i++) {
        const startTime = newTurn();
        const user = await registerAndLogin(app, 'customer');
        const booking = await book(user.token, startTime);
        const payment = await startPayment(user.token, booking.id);
        const results = await Promise.all([
          sendWebhook(payment, 'APPROVED'),
          api('post', `/bookings/${booking.id}/cancel`, user.token),
          api('post', '/bookings', user.token).send({ serviceId, startTime }),
        ]);
        expect(results.every((r) => r.status < 500)).toBe(true);
        const active = await db.manager.find(Booking, {
          where: { serviceId, startTime: new Date(startTime) },
        });
        const count = active.filter((b) =>
          ['pending', 'confirmed'].includes(b.status),
        ).length;
        expect(await isFree(startTime)).toBe(count === 0);
        expect(count).toBeLessThanOrEqual(1);
      }
    });
  });

  describe('unpaid bookings', () => {
    it('expire after the hold and free the slot', async () => {
      const startTime = newTurn();
      const booking = await book(customer.token, startTime);
      await ageBooking(booking.id, 16);
      await app.get(BookingsService).runMaintenance();

      expect(await bookingOf(booking.id)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'expired',
      });
      expect(await isFree(startTime)).toBe(true);
      await api('post', '/payments', customer.token)
        .send({ bookingId: booking.id })
        .expect(409);
    });

    it('do not expire before the hold ends', async () => {
      const booking = await book(customer.token, newTurn());
      await ageBooking(booking.id, 13);
      await app.get(BookingsService).runMaintenance();
      expect((await bookingOf(booking.id)).status).toBe('pending');
    });

    it('do not hold up another customer once expired', async () => {
      const startTime = newTurn();
      const booking = await book(customer.token, startTime);
      await ageBooking(booking.id, 16);
      await book(other.token, startTime);
    });

    it('can be cancelled close to the start time', async () => {
      const startTime = newTurn(2);
      const booking = await book(customer.token, startTime);
      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);
    });

    it('are limited to 3 per customer', async () => {
      for (let i = 0; i < 3; i++) await book(customer.token, newTurn());
      await api('post', '/bookings', customer.token)
        .send({ serviceId, startTime: newTurn() })
        .expect(409);
    });
  });

  describe('payments', () => {
    it('a late approval never double-books: the money is flagged for refund', async () => {
      const startTime = newTurn();
      const first = await book(customer.token, startTime);
      const firstPayment = await startPayment(customer.token, first.id);
      await ageBooking(first.id, 16);

      const second = await book(other.token, startTime);
      await simulatePayment(app, other.token, second.id);
      await sendWebhook(firstPayment, 'APPROVED').expect(200);

      expect((await bookingOf(first.id)).status).toBe('cancelled');
      expect((await bookingOf(second.id)).status).toBe('confirmed');
      const payment = await api(
        'get',
        `/payments/booking/${first.id}`,
        customer.token,
      );
      expect(payment.body.data.status).toBe('refund_pending');
    });

    it('a late approval recovers the booking when the slot is still free', async () => {
      const startTime = newTurn();
      const booking = await book(customer.token, startTime);
      const payment = await startPayment(customer.token, booking.id);
      await ageBooking(booking.id, 16);
      await app.get(BookingsService).runMaintenance();
      await sendWebhook(payment, 'APPROVED').expect(200);

      expect((await bookingOf(booking.id)).status).toBe('confirmed');
      expect(await isFree(startTime)).toBe(false);
    });

    it('a payment approved after the customer cancelled is refunded, not confirmed', async () => {
      const startTime = newTurn();
      const booking = await book(customer.token, startTime);
      const payment = await startPayment(customer.token, booking.id);
      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);
      await sendWebhook(payment, 'APPROVED').expect(200);
      expect((await bookingOf(booking.id)).status).toBe('cancelled');
      expect(await isFree(startTime)).toBe(true);
    });

    it('rejects wrong amounts, malformed events and reused transactions', async () => {
      const a = await book(customer.token, newTurn());
      const b = await book(customer.token, newTurn());
      const paymentA = await startPayment(customer.token, a.id);
      const paymentB = await startPayment(customer.token, b.id);

      await sendWebhook({ ...paymentA, amountCents: 1 }, 'APPROVED').expect(
        400,
      );
      await api('post', '/payments/webhook').send({}).expect(400);
      await sendWebhook(paymentA, 'APPROVED', 'same-transaction').expect(200);
      await sendWebhook(paymentB, 'APPROVED', 'same-transaction').expect(409);
      expect((await bookingOf(b.id)).status).toBe('pending');
    });

    it('tracks the refund of a paid booking until the owner returns the money', async () => {
      const booking = await book(customer.token, newTurn());
      await simulatePayment(app, customer.token, booking.id);
      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);

      const refunds = async () =>
        (
          await api(
            'get',
            `/bookings/business/${businessId}/tasks`,
            owner.token,
          )
        ).body.data.refund;
      expect(await refunds()).toMatchObject([
        { id: booking.id, paidCents: 0, refundCents: booking.depositCents },
      ]);

      const refund = `/payments/booking/${booking.id}/refunded`;
      await api(
        'post',
        refund,
        (await registerAndLogin(app, 'business_owner')).token,
      ).expect(403);
      await api('post', refund, owner.token).expect(201);
      await api('post', refund, owner.token).expect(409);
      expect(await refunds()).toEqual([]);
    });

    it('a rejected simulated payment frees the slot', async () => {
      const startTime = newTurn();
      const booking = await book(customer.token, startTime);
      await simulatePayment(app, customer.token, booking.id, 'rejected');
      expect((await bookingOf(booking.id)).cancellationReason).toBe(
        'payment_rejected',
      );
      expect(await isFree(startTime)).toBe(true);
    });

    it('only the customer who booked can simulate the payment', async () => {
      const booking = await book(customer.token, newTurn());
      await api('post', `/payments/booking/${booking.id}/simulate`, other.token)
        .send({ outcome: 'approved' })
        .expect(403);
    });
  });

  describe('owner panel', () => {
    it('shows who booked and when, without sensitive data', async () => {
      const startTime = newTurn();
      const booking = await book(customer.token, startTime);
      await simulatePayment(app, customer.token, booking.id);
      const res = await api(
        'get',
        `/bookings/business/${businessId}`,
        owner.token,
      ).expect(200);
      expect(res.body.data[0]).toMatchObject({
        startTime,
        paymentStatus: 'approved',
        customer: { fullName: 'Ana Cliente', phone: '+573109876543' },
      });
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
      const mine = await api('get', '/bookings/me', customer.token).expect(200);
      expect(mine.body.data[0].customer).toBeUndefined();
    });

    it('completes finished bookings and keeps the others', async () => {
      const paid = await book(customer.token, newTurn());
      await simulatePayment(app, customer.token, paid.id);
      const finished = await book(customer.token, newTurn());
      await simulatePayment(app, customer.token, finished.id);
      await moveBack(finished.id, 2);
      await app.get(BookingsService).runMaintenance();

      expect((await bookingOf(paid.id)).status).toBe('confirmed');
      expect((await bookingOf(finished.id)).status).toBe('completed');
    });

    it('lets the owner cancel, notifies the customer and drops the reminders', async () => {
      const startTime = newTurn(30);
      const booking = await book(customer.token, startTime);
      await simulatePayment(app, customer.token, booking.id);
      const stranger = await registerAndLogin(app, 'business_owner');
      const path = `/bookings/${booking.id}/cancel-by-business`;
      await api('post', path, stranger.token).expect(403);
      await api('post', path, owner.token).expect(201);

      const rows = await db.manager.findBy(Notification, {
        bookingId: booking.id,
      });
      expect(
        rows.filter((n) => n.type.startsWith('reminder')).map((n) => n.status),
      ).toEqual(Array(4).fill('cancelled'));
      const notices = rows.filter((n) => n.type === 'cancellation');
      expect(notices.every((n) => n.userId === customer.userId)).toBe(true);
      expect(notices).toHaveLength(2);
    });

    it('protects services and businesses with active bookings', async () => {
      const booking = await book(customer.token, newTurn());
      await api('delete', `/services/${serviceId}`, owner.token).expect(409);
      await api('delete', `/businesses/${businessId}`, owner.token).expect(409);

      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);
      await api('delete', `/services/${serviceId}`, owner.token).expect(200);
      await api('post', '/bookings', customer.token)
        .send({ serviceId, startTime: newTurn() })
        .expect(404);
    });

    it('keeps suspensions and refuses to book a suspended business', async () => {
      await db.query(
        `UPDATE businesses SET status = 'suspended' WHERE id = $1`,
        [businessId],
      );
      await api(
        'post',
        `/businesses/${businessId}/publish`,
        owner.token,
      ).expect(403);
      await api('post', '/bookings', customer.token)
        .send({ serviceId, startTime: newTurn() })
        .expect(404);
    });
  });

  describe('access and validation', () => {
    const register = (body: object) =>
      api('post', '/auth/register').send({
        email: uniqueEmail('x'),
        password: TEST_PASSWORD,
        fullName: 'X',
        role: 'customer',
        ...body,
      });

    it('treats the email as case-insensitive', async () => {
      const email = uniqueEmail('Mayus');
      await register({ email }).expect(201);
      await register({ email: email.toUpperCase() }).expect(409);
      await api('post', '/auth/login')
        .send({ email: ` ${email.toUpperCase()} `, password: TEST_PASSWORD })
        .expect(200);
    });

    it('handles simultaneous registrations with the same email', async () => {
      const email = uniqueEmail('dup');
      const results = await Promise.all(
        [1, 2, 3].map(() => register({ email })),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    });

    it('rejects empty names and invalid phones', async () => {
      await register({ fullName: '   ' }).expect(400);
      await register({ phone: 'abc' }).expect(400);
    });

    it('invalidates the session of a deleted user', async () => {
      await db.query(`UPDATE users SET deleted_at = now() WHERE id = $1`, [
        customer.userId,
      ]);
      await api('get', '/bookings/me', customer.token).expect(401);
    });

    it('answers 400, not 500, to bad ids and null fields', async () => {
      await api('get', '/businesses/abc').expect(400);
      await api('patch', `/businesses/${businessId}`, owner.token)
        .send({ name: null })
        .expect(400);
      const res = await api('patch', `/businesses/${businessId}`, owner.token)
        .send({ description: null })
        .expect(200);
      expect(res.body.data.name).toBe('Cancha de prueba');
    });

    it('only accepts cities from the list', async () => {
      await api('patch', `/businesses/${businessId}`, owner.token)
        .send({ cityCode: '99999' })
        .expect(400);
      const res = await api('patch', `/businesses/${businessId}`, owner.token)
        .send({ cityCode: '63001' })
        .expect(200);
      expect(res.body.data.city).toBe('Armenia');
      const cities = await api('get', '/cities').expect(200);
      expect(cities.body.data).toHaveLength(1122);
    });
  });
});
