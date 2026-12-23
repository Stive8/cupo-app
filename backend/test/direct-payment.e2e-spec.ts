import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { BookingsService } from '../src/bookings/bookings.service';
import { createTestApp } from './utils/test-app';
import {
  businessBody,
  createBooking,
  newCustomer,
  registerOwner,
  TestBooking,
  TestUser,
  turnIn,
  uniqueEmail,
} from './utils/fixtures';

const ACCOUNT = {
  holder: 'Marta Ruiz',
  nequi: '300 123 4567',
  breb: '@canchamarta',
};
const SAVED = { ...ACCOUNT, nequi: '+573001234567' };

describe('Deposits paid straight to the business (e2e)', () => {
  let app: INestApplication;
  let owner: TestUser;
  let businessId: string;
  let serviceId: string;

  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    owner = await registerOwner(app);
    const res = await http('post', '/businesses', owner.token)
      .send({ ...businessBody(), directPayment: ACCOUNT })
      .expect(201);
    businessId = res.body.data.id;
    serviceId = res.body.data.services[0].id;
  });

  const book = (hours = 72) =>
    createBooking(app, newCustomer(), serviceId, turnIn(hours));
  const answer = (
    { id }: TestBooking,
    received: boolean,
    token = owner.token,
  ) => http('post', `/payments/booking/${id}/answer`, token).send({ received });
  const see = async ({ link }: TestBooking) =>
    (await http('get', `/bookings/link/${link}`).expect(200)).body.data;
  const tasks = async () =>
    (
      await http(
        'get',
        `/bookings/business/${businessId}/tasks`,
        owner.token,
      ).expect(200)
    ).body.data;
  const cancel = ({ link }: TestBooking) =>
    http('post', `/bookings/link/${link}/cancel`).send({
      refundCents: 0,
      keptCents: 0,
    });
  /** Los avisos de una reserva, sin repetir por WhatsApp y correo. */
  const notices = async ({ id }: TestBooking): Promise<string[]> =>
    (
      await db().query<{ type: string }[]>(
        `SELECT DISTINCT type, user_id FROM notifications WHERE booking_id = $1`,
        [id],
      )
    ).map(({ type }) => type);
  const db = () => app.get<DataSource>(getDataSourceToken());
  /** Pasa el plazo sin que el negocio responda. */
  const expire = async ({ id }: TestBooking) => {
    await db().query(
      `UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1`,
      [id],
    );
    await app.get(BookingsService).runMaintenance();
  };
  const hoursLeft = async (booking: TestBooking) =>
    (Date.parse((await see(booking)).expiresAt) - Date.now()) / 3_600_000;

  it('holds the hour until the business says the deposit arrived', async () => {
    const booking = await book();
    const pay = await http('post', `/payments/link/${booking.link}`).expect(
      201,
    );
    expect(pay.body.data).toMatchObject({
      direct: SAVED,
      amountCents: booking.depositCents,
      reference: null,
    });
    // Nadie tiene que avisar: el negocio lo ve por confirmar desde ya.
    expect(await see(booking)).toMatchObject({
      status: 'pending',
      isDirect: true,
      awaitsAnswer: true,
      paidCents: 0,
      canCancel: true,
    });
    expect((await tasks()).confirm).toMatchObject([{ id: booking.id }]);
    expect(await notices(booking)).toEqual(['payment_reported']);

    await answer(booking, true).expect(201);
    expect(await see(booking)).toMatchObject({
      status: 'confirmed',
      expiresAt: null,
      paidCents: booking.depositCents,
      cancelRefundCents: booking.depositCents,
    });
    expect(await notices(booking)).toContain('confirmation');
    expect((await tasks()).confirm).toEqual([]);
    await answer(booking, false).expect(409);
    await http('post', `/payments/link/${booking.link}`).expect(409);

    const history = await http(
      'get',
      `/bookings/${booking.id}/history`,
      owner.token,
    );
    expect(history.body.data).toMatchObject([
      { type: 'created' },
      { type: 'paid', actor: 'business', details: { provider: 'direct' } },
    ]);
    const accounts = await http(
      'get',
      `/accounts/${businessId}?period=day`,
      owner.token,
    ).expect(200);
    expect(accounts.body.data.byProvider).toMatchObject({
      direct: booking.depositCents,
      wompi: 0,
    });
  });

  it('gives the business up to 12 hours, and never past the start', async () => {
    expect(await hoursLeft(await book(72))).toBeCloseTo(12, 1);
    const soon = await book(3);
    const { expiresAt, startTime } = await see(soon);
    expect(expiresAt).toBe(startTime);
  });

  it('frees the hour if the money never arrived', async () => {
    const booking = await book();
    await answer(booking, false).expect(201);
    expect(await see(booking)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'payment_rejected',
      refundCents: 0,
    });
    await createBooking(app, newCustomer(), serviceId, turnIn(72));
  });

  it('lets the customer let go of it before paying, and asks the business nothing', async () => {
    const booking = await book();
    await cancel(booking).expect(201);
    expect(await see(booking)).toMatchObject({
      status: 'cancelled',
      awaitsAnswer: false,
    });
    expect((await tasks()).confirm).toEqual([]);
    await answer(booking, true).expect(409);
  });

  it('makes the business say if the money arrived before cancelling', async () => {
    const booking = await book();
    await http(
      'post',
      `/bookings/${booking.id}/cancel-by-business`,
      owner.token,
    ).expect(409);
  });

  it('recovers an expired booking if the money had arrived and the hour is free', async () => {
    const late = await book();
    await expire(late);
    expect(await see(late)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'expired',
      awaitsAnswer: true,
    });
    // Los dos se enteran: ella pudo pagar, y al negocio le falta responder.
    const cancellations = (await notices(late)).filter(
      (type) => type === 'cancellation',
    );
    expect(cancellations).toHaveLength(2);
    expect((await tasks()).confirm).toMatchObject([{ id: late.id }]);
    await answer(late, true).expect(201);
    expect((await see(late)).status).toBe('confirmed');
  });

  it('has the business refund it if someone else took the hour', async () => {
    const lost = await book(80);
    await expire(lost);
    const other = await book(80);
    await http('delete', `/businesses/${businessId}`, owner.token).expect(409);

    await answer(lost, true).expect(201);
    expect(await see(lost)).toMatchObject({
      status: 'cancelled',
      awaitsAnswer: false,
      refundCents: lost.depositCents,
    });
    const after = await tasks();
    expect(after.confirm).toMatchObject([{ id: other.id }]);
    expect(after.refund).toMatchObject([{ id: lost.id }]);
    expect((await see(other)).status).toBe('pending');
  });

  it('closes an expired one if the money never arrived', async () => {
    const lost = await book(80);
    await expire(lost);
    await answer(lost, false).expect(201);
    expect(await see(lost)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'payment_rejected',
      refundCents: 0,
    });
    expect((await tasks()).confirm).toEqual([]);
    const history = await http(
      'get',
      `/bookings/${lost.id}/history`,
      owner.token,
    );
    expect(history.body.data.at(-1)).toMatchObject({
      type: 'cancelled',
      actor: 'business',
      details: { reason: 'payment_rejected' },
    });
  });

  it('keeps the deposit on a late cancellation and never lets it be undone as a collection', async () => {
    const booking = await book(3);
    await answer(booking, true).expect(201);
    const payment = await http(
      'get',
      `/payments/booking/${booking.id}`,
      owner.token,
    );
    await http(
      'delete',
      `/payments/${payment.body.data.id}`,
      owner.token,
    ).expect(404);
    await http('post', `/bookings/link/${booking.link}/cancel`)
      .send({ refundCents: 0, keptCents: booking.depositCents })
      .expect(201);
    expect(await see(booking)).toMatchObject({
      status: 'cancelled',
      refundCents: 0,
      paidCents: booking.depositCents,
    });
  });

  it('shows where to pay only to the owner and to whoever has to pay', async () => {
    const profile = await http('get', `/businesses/${businessId}`).expect(200);
    expect(profile.body.data.hasDirectPayment).toBe(true);
    const list = await http('get', '/businesses').expect(200);
    for (const body of [profile.body, list.body]) {
      expect(JSON.stringify(body)).not.toContain(ACCOUNT.breb);
    }
    const mine = await http('get', '/businesses/me', owner.token);
    expect(mine.body.data[0].directPayment).toEqual(SAVED);
  });

  it('only lets the owner change where the money goes', async () => {
    const invite = await http(
      'post',
      `/team/business/${businessId}`,
      owner.token,
    ).send({ name: 'Kevin' });
    const joined = await http(
      'post',
      `/team/invitations/${invite.body.data.token}/accept`,
    ).send({ email: uniqueEmail('staff'), password: 'password123' });
    const staff = joined.body.data.accessToken as string;

    await http('patch', `/businesses/${businessId}`, staff)
      .send({ directPayment: { ...ACCOUNT, nequi: '3109998877' } })
      .expect(403);
    const seen = await http('get', '/businesses/me', staff);
    expect(seen.body.data[0]).toMatchObject({
      directPayment: null,
      hasDirectPayment: true,
    });
    // Cambiar otra cosa no la borra.
    await http('patch', `/businesses/${businessId}`, staff)
      .send({ name: 'Otro nombre' })
      .expect(200);
    const booking = await book();
    await answer(booking, true, staff).expect(201);

    await http('patch', `/businesses/${businessId}`, owner.token)
      .send({ directPayment: null })
      .expect(200);
    const mine = await http('get', '/businesses/me', owner.token);
    expect(mine.body.data[0].directPayment).toBeNull();
  });

  it('is only for businesses that take it, and only their team answers', async () => {
    const booking = await book();
    const stranger = await registerOwner(app);
    await answer(booking, true, stranger.token).expect(403);

    const other = await http('post', '/businesses', stranger.token)
      .send(businessBody())
      .expect(201);
    const plain = await createBooking(
      app,
      newCustomer(),
      other.body.data.services[0].id,
      turnIn(72),
    );
    await answer(plain, true, stranger.token).expect(409);
  });

  it.each([
    ['no account', { holder: 'Marta', nequi: null, breb: null }],
    ['no holder', { holder: ' ', nequi: '3001234567', breb: null }],
    ['a bad phone', { holder: 'Marta', nequi: '123', breb: null }],
    ['a key with spaces', { holder: 'Marta', nequi: null, breb: 'mi llave' }],
  ])('rejects %s', async (_, directPayment) => {
    await http('patch', `/businesses/${businessId}`, owner.token)
      .send({ directPayment })
      .expect(400);
  });
});
