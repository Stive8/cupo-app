import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { BookingsService } from '../src/bookings/bookings.service';
import { Booking } from '../src/bookings/entities/booking.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { AvailabilitySlot } from '../src/slots/entities/availability-slot.entity';
import { createTestApp } from './utils/test-app';
import {
  createActiveBusiness,
  createBooking,
  createService,
  createSlot,
  registerAndLogin,
  simulatePayment,
  TEST_PASSWORD,
  TestUser,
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
  let nextStart: number;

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
    nextStart = Date.now() + 72 * HOUR;
  });

  const api = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  const newSlot = (start?: number) => {
    const at = start ?? nextStart;
    if (start === undefined) nextStart += 2 * HOUR;
    return createSlot(
      app,
      owner.token,
      businessId,
      serviceId,
      new Date(at).toISOString(),
      new Date(at + HOUR).toISOString(),
    );
  };

  const bookingOf = (id: string) => db.manager.findOneByOrFail(Booking, { id });
  const slotOf = (id: string) =>
    db.manager.findOneByOrFail(AvailabilitySlot, { id });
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
      const slotId = await newSlot();
      const results = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          api('post', '/bookings', i % 2 ? customer.token : other.token).send({
            slotId,
          }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    });

    it('never blocks or deletes a slot that is being booked', async () => {
      for (let i = 0; i < 8; i++) {
        const slotId = await newSlot();
        const user = await registerAndLogin(app, 'customer');
        const change =
          i % 2
            ? api('post', `/slots/${slotId}/block`, owner.token)
            : api('delete', `/slots/${slotId}`, owner.token);
        const [booking, edit] = await Promise.all([
          api('post', '/bookings', user.token).send({ slotId }),
          change,
        ]);
        expect(
          [booking.status < 300, edit.status < 300].filter(Boolean),
        ).toHaveLength(1);
      }
    });

    it('releases the slot once when the same booking is cancelled several times', async () => {
      const slotId = await newSlot();
      await api('patch', `/slots/${slotId}`, owner.token)
        .send({ capacity: 3 })
        .expect(200);
      const booking = await createBooking(app, customer.token, slotId);
      await createBooking(app, other.token, slotId);

      const results = await Promise.all(
        [1, 2, 3, 4].map(() =>
          api('post', `/bookings/${booking.id}/cancel`, customer.token),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect((await slotOf(slotId)).bookedCount).toBe(1);
    });

    it('creates one payment when the pay page is opened several times at once', async () => {
      const booking = await createBooking(app, customer.token, await newSlot());
      const payments = await Promise.all(
        [1, 2, 3, 4].map(() => startPayment(customer.token, booking.id)),
      );
      expect(new Set(payments.map((p) => p.reference)).size).toBe(1);
    });

    it('creates a single slot out of simultaneous overlapping ones', async () => {
      const body = {
        businessId,
        serviceId,
        startTime: new Date(nextStart).toISOString(),
        endTime: new Date(nextStart + HOUR).toISOString(),
      };
      const results = await Promise.all(
        [1, 2, 3, 4].map(() => api('post', '/slots', owner.token).send(body)),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    });

    it('survives booking, cancelling and paying at the same time', async () => {
      for (let i = 0; i < 5; i++) {
        const slotId = await newSlot();
        const user = await registerAndLogin(app, 'customer');
        const booking = await createBooking(app, user.token, slotId);
        const payment = await startPayment(user.token, booking.id);
        const results = await Promise.all([
          sendWebhook(payment, 'APPROVED'),
          api('post', `/bookings/${booking.id}/cancel`, user.token),
          api('post', '/bookings', user.token).send({ slotId }),
        ]);
        expect(results.every((r) => r.status < 500)).toBe(true);
        const active = await db.manager.find(Booking, { where: { slotId } });
        const count = active.filter((b) =>
          ['pending', 'confirmed'].includes(b.status),
        ).length;
        expect((await slotOf(slotId)).bookedCount).toBe(count);
        expect(count).toBeLessThanOrEqual(1);
      }
    });
  });

  describe('unpaid bookings', () => {
    it('expire after the hold and free the slot', async () => {
      const slotId = await newSlot();
      const booking = await createBooking(app, customer.token, slotId);
      await ageBooking(booking.id, 16);
      await app.get(BookingsService).runMaintenance();

      expect(await bookingOf(booking.id)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'expired',
      });
      expect((await slotOf(slotId)).status).toBe('available');
      await api('post', '/payments', customer.token)
        .send({ bookingId: booking.id })
        .expect(409);
    });

    it('do not expire before the hold ends', async () => {
      const booking = await createBooking(app, customer.token, await newSlot());
      await ageBooking(booking.id, 13);
      await app.get(BookingsService).runMaintenance();
      expect((await bookingOf(booking.id)).status).toBe('pending');
    });

    it('do not hold up another customer once expired', async () => {
      const slotId = await newSlot();
      const booking = await createBooking(app, customer.token, slotId);
      await ageBooking(booking.id, 16);
      await createBooking(app, other.token, slotId);
    });

    it('can be cancelled close to the start time', async () => {
      const slotId = await newSlot(Date.now() + 2 * HOUR);
      const booking = await createBooking(app, customer.token, slotId);
      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);
    });

    it('are limited to 3 per customer', async () => {
      const slots = [
        await newSlot(),
        await newSlot(),
        await newSlot(),
        await newSlot(),
      ];
      for (const slotId of slots.slice(0, 3))
        await createBooking(app, customer.token, slotId);
      await api('post', '/bookings', customer.token)
        .send({ slotId: slots[3] })
        .expect(409);
    });
  });

  describe('payments', () => {
    it('a late approval never double-books: the money is flagged for refund', async () => {
      const slotId = await newSlot();
      const first = await createBooking(app, customer.token, slotId);
      const firstPayment = await startPayment(customer.token, first.id);
      await ageBooking(first.id, 16);

      const second = await createBooking(app, other.token, slotId);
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
      const slotId = await newSlot();
      const booking = await createBooking(app, customer.token, slotId);
      const payment = await startPayment(customer.token, booking.id);
      await ageBooking(booking.id, 16);
      await app.get(BookingsService).runMaintenance();
      await sendWebhook(payment, 'APPROVED').expect(200);

      expect((await bookingOf(booking.id)).status).toBe('confirmed');
      expect((await slotOf(slotId)).status).toBe('booked');
    });

    it('a payment approved after the customer cancelled is refunded, not confirmed', async () => {
      const slotId = await newSlot();
      const booking = await createBooking(app, customer.token, slotId);
      const payment = await startPayment(customer.token, booking.id);
      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);
      await sendWebhook(payment, 'APPROVED').expect(200);
      expect((await bookingOf(booking.id)).status).toBe('cancelled');
      expect((await slotOf(slotId)).status).toBe('available');
    });

    it('rejects wrong amounts, malformed events and reused transactions', async () => {
      const a = await createBooking(app, customer.token, await newSlot());
      const b = await createBooking(app, customer.token, await newSlot());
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
      const booking = await createBooking(app, customer.token, await newSlot());
      await simulatePayment(app, customer.token, booking.id);
      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);

      const stats = () =>
        api('get', `/bookings/business/${businessId}/stats`, owner.token);
      expect((await stats()).body.data).toMatchObject({
        depositCents: 0,
        refundPendingCents: booking.depositCents,
      });

      const refund = `/payments/booking/${booking.id}/refunded`;
      await api(
        'post',
        refund,
        (await registerAndLogin(app, 'business_owner')).token,
      ).expect(403);
      await api('post', refund, owner.token).expect(201);
      await api('post', refund, owner.token).expect(409);
      expect((await stats()).body.data.refundPendingCents).toBe(0);
    });

    it('a rejected simulated payment frees the slot', async () => {
      const slotId = await newSlot();
      const booking = await createBooking(app, customer.token, slotId);
      await simulatePayment(app, customer.token, booking.id, 'rejected');
      expect((await bookingOf(booking.id)).cancellationReason).toBe(
        'payment_rejected',
      );
      expect((await slotOf(slotId)).status).toBe('available');
    });

    it('only the customer who booked can simulate the payment', async () => {
      const booking = await createBooking(app, customer.token, await newSlot());
      await api('post', `/payments/booking/${booking.id}/simulate`, other.token)
        .send({ outcome: 'approved' })
        .expect(403);
    });
  });

  describe('schedule', () => {
    const slotBody = (start: number, minutes = 60) => ({
      businessId,
      serviceId,
      startTime: new Date(start).toISOString(),
      endTime: new Date(start + minutes * 60_000).toISOString(),
    });

    it('rejects past, overlapping, wrong-length and zone-less slots', async () => {
      const post = (body: object) =>
        api('post', '/slots', owner.token).send(body);
      await newSlot(nextStart);
      await post(slotBody(Date.now() - HOUR)).expect(400);
      await post(slotBody(nextStart + HOUR / 2)).expect(409);
      await post(slotBody(nextStart + 5 * HOUR, 90)).expect(400);
      await post({
        ...slotBody(nextStart),
        startTime: '2037-01-01T10:00:00',
        endTime: '2037-01-01T11:00:00',
      }).expect(400);
      // Seguidos sí: uno termina cuando empieza el otro.
      await post(slotBody(nextStart + HOUR)).expect(201);
    });

    it('hides started slots and refuses to book them', async () => {
      const slotId = await newSlot();
      await db.manager.update(
        AvailabilitySlot,
        { id: slotId },
        { startTime: new Date(Date.now() - 60_000) },
      );
      const list = await api('get', `/slots/business/${businessId}`).expect(
        200,
      );
      expect(list.body.data.some((s: { id: string }) => s.id === slotId)).toBe(
        false,
      );
      await api('post', '/bookings', customer.token)
        .send({ slotId })
        .expect(409);
    });

    it('creates repeated slots in Colombian time and skips existing ones', async () => {
      // 2037-06-01 es lunes; lunes y miércoles de esa semana, de 6 p. m. a medianoche.
      const body = {
        businessId,
        serviceId,
        fromDate: '2037-06-01',
        toDate: '2037-06-07',
        weekdays: [1, 3],
        openTime: '18:00',
        closeTime: '00:00',
      };
      const first = await api('post', '/slots/bulk', owner.token)
        .send(body)
        .expect(201);
      expect(first.body.data).toEqual({ created: 12, skipped: 0 });
      const again = await api('post', '/slots/bulk', owner.token)
        .send(body)
        .expect(201);
      expect(again.body.data).toEqual({ created: 0, skipped: 12 });

      const list = await api(
        'get',
        `/slots/business/${businessId}?from=2037-05-31`,
      ).expect(200);
      expect(list.body.data[0].startTime).toBe('2037-06-01T23:00:00.000Z');
    });

    it('deletes a slot with cancelled history and keeps the history readable', async () => {
      const slotId = await newSlot();
      const booking = await createBooking(app, customer.token, slotId);
      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);
      await api('delete', `/slots/${slotId}`, owner.token).expect(200);
      const mine = await api('get', '/bookings/me', customer.token).expect(200);
      expect(mine.body.data[0].startTime).toBeDefined();
    });
  });

  describe('owner panel', () => {
    it('shows who booked and when, without sensitive data', async () => {
      const slotId = await newSlot();
      const booking = await createBooking(app, customer.token, slotId);
      await simulatePayment(app, customer.token, booking.id);
      const res = await api(
        'get',
        `/bookings/business/${businessId}`,
        owner.token,
      ).expect(200);
      expect(res.body.data[0]).toMatchObject({
        startTime: (await slotOf(slotId)).startTime.toISOString(),
        paymentStatus: 'approved',
        customer: { fullName: 'Ana Cliente', phone: '+573109876543' },
      });
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
      const mine = await api('get', '/bookings/me', customer.token).expect(200);
      expect(mine.body.data[0].customer).toBeUndefined();
    });

    it('counts stats and completes finished bookings', async () => {
      const paid = await createBooking(app, customer.token, await newSlot());
      await simulatePayment(app, customer.token, paid.id);
      const finishedSlot = await newSlot();
      const finished = await createBooking(app, customer.token, finishedSlot);
      await simulatePayment(app, customer.token, finished.id);
      await createBooking(app, customer.token, await newSlot());
      await db.manager.update(
        AvailabilitySlot,
        { id: finishedSlot },
        {
          startTime: new Date(Date.now() - 2 * HOUR),
          endTime: new Date(Date.now() - HOUR),
        },
      );
      await app.get(BookingsService).runMaintenance();

      const res = await api(
        'get',
        `/bookings/business/${businessId}/stats`,
        owner.token,
      );
      expect(res.body.data).toMatchObject({
        pending: 1,
        confirmed: 1,
        completed: 1,
        cancelled: 0,
        depositCents: paid.depositCents + finished.depositCents,
      });
      expect(res.body.data.upcoming.map((b: { id: string }) => b.id)).toEqual([
        paid.id,
      ]);
      await api(
        'get',
        `/bookings/business/${businessId}/stats`,
        customer.token,
      ).expect(403);
    });

    it('lets the owner cancel, notifies the customer and drops the reminders', async () => {
      const slotId = await newSlot(Date.now() + 30 * HOUR);
      const booking = await createBooking(app, customer.token, slotId);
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
      const booking = await createBooking(app, customer.token, await newSlot());
      await api('delete', `/services/${serviceId}`, owner.token).expect(409);
      await api('delete', `/businesses/${businessId}`, owner.token).expect(409);
      await api('patch', `/services/${serviceId}`, owner.token)
        .send({ durationMinutes: 90 })
        .expect(409);

      await api(
        'post',
        `/bookings/${booking.id}/cancel`,
        customer.token,
      ).expect(201);
      await api('delete', `/services/${serviceId}`, owner.token).expect(200);
      const list = await api('get', `/slots/business/${businessId}`).expect(
        200,
      );
      expect(
        list.body.data.some(
          (s: { serviceId: string }) => s.serviceId === serviceId,
        ),
      ).toBe(false);
    });

    it('requires a service and a slot to publish, and keeps suspensions', async () => {
      const res = await api('post', '/businesses', owner.token)
        .send({ name: 'Vacía', address: 'x', city: 'Cali' })
        .expect(201);
      await api(
        'post',
        `/businesses/${res.body.data.id}/publish`,
        owner.token,
      ).expect(400);

      await db.query(
        `UPDATE businesses SET status = 'suspended' WHERE id = $1`,
        [businessId],
      );
      await api(
        'post',
        `/businesses/${businessId}/publish`,
        owner.token,
      ).expect(403);
      const slotId = await newSlot();
      await api('post', '/bookings', customer.token)
        .send({ slotId })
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

    it('finds cities regardless of case and accents', async () => {
      const city = `Bogotá ${Date.now()}`;
      await api('patch', `/businesses/${businessId}`, owner.token)
        .send({ city })
        .expect(200);
      const find = (q: string) =>
        api('get', `/businesses?city=${encodeURIComponent(q)}`);
      const plain = await find(city.toLowerCase().replace('á', 'a')).expect(
        200,
      );
      expect(plain.body.data).toHaveLength(1);
      expect(plain.body.data[0].services.length).toBeGreaterThan(0);
      expect((await find('%')).body.data).toHaveLength(0);
    });
  });
});
