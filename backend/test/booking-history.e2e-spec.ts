import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { BookingsService } from '../src/bookings/bookings.service';
import { createTestApp } from './utils/test-app';
import {
  createActiveBusiness,
  createBooking,
  newCustomer,
  registerOwner,
  simulatePayment,
  TestUser,
  turnIn,
} from './utils/fixtures';

const PRICE = 5_000_000;

interface Event {
  type: string;
  actor: string;
  actorName: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

describe('Booking history (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let owner: TestUser;
  let businessId: string;
  let serviceId: string;

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    db = app.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await app.close();
  });

  const api = (
    method: 'get' | 'post' | 'delete',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  beforeEach(async () => {
    owner = await registerOwner(app, { fullName: 'Marta Dueña' });
    businessId = await createActiveBusiness(app, owner.token);
    const res = await api('get', `/services/business/${businessId}`);
    serviceId = res.body.data[0].id;
  });

  const history = async (id: string): Promise<Event[]> =>
    (await api('get', `/bookings/${id}/history`, owner.token).expect(200)).body
      .data;
  const steps = async (id: string) =>
    (await history(id)).map(({ type, actor }) => `${type} ${actor}`);
  const start = (id: string) =>
    db.query(
      `UPDATE bookings SET start_time = now() - interval '1 hour', end_time = now() + interval '1 minute' WHERE id = $1`,
      [id],
    );
  const manual = async (startTime = turnIn(30)) =>
    (
      await api('post', `/bookings/business/${businessId}`, owner.token)
        .send({ serviceId, startTime, customerName: 'Andrés' })
        .expect(201)
    ).body.data as { id: string; source: string };

  it('tells the whole story of a booking made and changed by the customer', async () => {
    const booking = await createBooking(
      app,
      newCustomer(),
      serviceId,
      turnIn(48),
    );
    await simulatePayment(app, booking);
    const moved = turnIn(72);
    await api('post', `/bookings/link/${booking.link}/reschedule`)
      .send({ serviceId, startTime: moved })
      .expect(201);
    const { customerPhone } = newCustomer();
    const { body } = await api('post', `/bookings/link/${booking.link}/phone`)
      .send({ customerPhone })
      .expect(201);
    await api('post', `/bookings/link/${body.data.link}/cancel`)
      .send({ refundCents: booking.depositCents, keptCents: 0 })
      .expect(201);
    await api('post', `/payments/booking/${booking.id}/refunded`, owner.token);

    const events = await history(booking.id);
    expect(events.map(({ type, actor }) => `${type} ${actor}`)).toEqual([
      'created customer',
      'paid customer',
      'moved customer',
      'phone_corrected customer',
      'cancelled customer',
      'refunded business',
    ]);
    expect(events[1].details).toEqual({
      amountCents: booking.depositCents,
      provider: 'wompi',
    });
    expect(events[2].details).toMatchObject({
      from: { serviceName: 'Cancha inicial', totalCents: PRICE },
      to: { startTime: moved, staffName: null },
    });
    expect(events[4].details).toEqual({ reason: 'customer' });
    expect(events[5].actorName).toBe('Marta Dueña');
    // El celular del cliente no queda copiado en el historial.
    expect(JSON.stringify(events)).not.toContain(customerPhone);
  });

  it('says who in the business did each thing, undoing included', async () => {
    const { id } = await manual();
    await start(id);
    const setNoShow = (noShow: boolean) =>
      api('post', `/bookings/${id}/no-show`, owner.token)
        .send({ noShow })
        .expect(201);
    await setNoShow(true);
    await setNoShow(true);
    await setNoShow(false);
    const { body } = await api(
      'post',
      `/payments/booking/${id}/collect`,
      owner.token,
    )
      .send({ provider: 'cash' })
      .expect(201);
    const undo = () => api('delete', `/payments/${body.data.id}`, owner.token);
    expect((await undo()).status).toBeLessThan(300);
    expect((await undo()).status).toBe(404);

    const events = await history(id);
    expect(events.map(({ type }) => type)).toEqual([
      'created',
      'no_show',
      'no_show_undone',
      'collected',
      'collect_undone',
    ]);
    expect(events[3].details).toEqual({ amountCents: PRICE, provider: 'cash' });
    expect(new Set(events.map(({ actorName }) => actorName))).toEqual(
      new Set(['Marta Dueña']),
    );
  });

  it('writes nothing when the change is refused', async () => {
    const { id } = await manual();
    await api('post', `/bookings/${id}/no-show`, owner.token)
      .send({ noShow: true })
      .expect(409);
    await api('post', `/payments/booking/${id}/refunded`, owner.token).expect(
      409,
    );
    expect(await steps(id)).toEqual(['created business']);
  });

  it('records rejected payments and expired holds as nobody’s doing', async () => {
    const rejected = await createBooking(
      app,
      newCustomer(),
      serviceId,
      turnIn(50),
    );
    await simulatePayment(app, rejected, 'rejected');
    const expired = await createBooking(
      app,
      newCustomer(),
      serviceId,
      turnIn(51),
    );
    await db.query(
      `UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1`,
      [expired.id],
    );
    await app.get(BookingsService).runMaintenance();

    for (const [{ id }, reason] of [
      [rejected, 'payment_rejected'],
      [expired, 'expired'],
    ] as const) {
      const events = await history(id);
      expect(events.at(-1)).toMatchObject({
        type: 'cancelled',
        actor: 'system',
        actorName: null,
        details: { reason },
      });
      expect(events).toHaveLength(2);
    }
  });

  it('gives the owner everything that happened, newest first', async () => {
    const { id } = await manual();
    const booking = await createBooking(
      app,
      newCustomer({ customerName: 'Ana' }),
      serviceId,
      turnIn(40),
    );
    await simulatePayment(app, booking);
    await api('post', `/bookings/${id}/cancel-by-business`, owner.token).expect(
      201,
    );

    const path = `/bookings/business/${businessId}/history`;
    const { events, sources } = (
      await api('get', path, owner.token).expect(200)
    ).body.data as {
      events: (Event & { booking: { customerName: string } })[];
      sources: object;
    };
    expect(
      events.map(({ type, booking: { customerName } }) => [type, customerName]),
    ).toEqual([
      ['cancelled', 'Andrés'],
      ['paid', 'Ana'],
      ['created', 'Ana'],
      ['created', 'Andrés'],
    ]);
    // La que se canceló no cuenta como cliente que llegó.
    expect(sources).toEqual({ marketplace: 0, link: 1, business: 0 });

    const other = await registerOwner(app);
    await api('get', path, other.token).expect(403);
    await api('get', path).expect(401);
  });

  it('shows when older bookings were made', async () => {
    const { id } = await manual();
    await db.query(`DELETE FROM booking_events WHERE booking_id = $1`, [id]);
    expect(await steps(id)).toEqual(['created business']);
  });

  it('is only for the business that owns the booking', async () => {
    const { id } = await manual();
    const other = await registerOwner(app);
    await api('get', `/bookings/${id}/history`, other.token).expect(403);
    await api('get', `/bookings/${id}/history`).expect(401);
  });

  it('keeps where each booking came from', async () => {
    const book = (hours: number, source?: string) =>
      api('post', '/bookings').send({
        ...newCustomer(),
        serviceIds: [serviceId],
        startTime: turnIn(hours),
        source,
      });
    expect((await book(60, 'marketplace')).body.data.source).toBe(
      'marketplace',
    );
    expect((await book(61)).body.data.source).toBe('link');
    expect((await manual(turnIn(62))).source).toBe('business');
    // Lo que anota el negocio no lo puede decir quien reserva.
    await book(63, 'business').expect(400);
  });
});
