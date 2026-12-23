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
  const report = ({ link }: TestBooking) =>
    http('post', `/payments/link/${link}/report`);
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
  /** Como si la hubiera hecho hace rato. */
  const age = async ({ id }: TestBooking) => {
    await app
      .get<DataSource>(getDataSourceToken())
      .query(
        `UPDATE bookings SET created_at = now() - interval '1 hour' WHERE id = $1`,
        [id],
      );
    await app.get(BookingsService).runMaintenance();
  };

  it('holds the hour from the moment they say they paid until the business confirms', async () => {
    const booking = await book();
    const pay = await http('post', `/payments/link/${booking.link}`).expect(
      201,
    );
    expect(pay.body.data).toMatchObject({
      direct: SAVED,
      amountCents: booking.depositCents,
      reference: null,
    });

    await report(booking).expect(201);
    // Tocar dos veces no anota dos pagos.
    await report(booking).expect(201);
    await age(booking);
    expect(await see(booking)).toMatchObject({
      status: 'pending',
      expiresAt: null,
      paidCents: 0,
      canCancel: false,
      canReportPayment: false,
    });
    expect((await tasks()).confirm).toMatchObject([{ id: booking.id }]);
    await http('post', `/payments/link/${booking.link}`).expect(409);

    await answer(booking, true).expect(201);
    expect(await see(booking)).toMatchObject({
      status: 'confirmed',
      paidCents: booking.depositCents,
      cancelRefundCents: booking.depositCents,
    });
    expect((await tasks()).confirm).toEqual([]);
    await answer(booking, false).expect(409);

    const history = await http(
      'get',
      `/bookings/${booking.id}/history`,
      owner.token,
    );
    expect(history.body.data).toMatchObject([
      { type: 'created' },
      { type: 'payment_reported', actor: 'customer' },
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

  it('frees the hour if the money never arrived', async () => {
    const booking = await book();
    await report(booking).expect(201);
    await answer(booking, false).expect(201);
    expect(await see(booking)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'payment_rejected',
      refundCents: 0,
      canReportPayment: false,
    });
    await report(booking).expect(409);
    await createBooking(app, newCustomer(), serviceId, turnIn(72));
  });

  it('cannot be cancelled by either side while the money is in doubt', async () => {
    const booking = await book();
    await report(booking).expect(201);
    await http('post', `/bookings/link/${booking.link}/cancel`)
      .send({ refundCents: 0, keptCents: 0 })
      .expect(409);
    await http(
      'post',
      `/bookings/${booking.id}/cancel-by-business`,
      owner.token,
    ).expect(409);
  });

  it('recovers an expired booking if they had paid and the hour is still free', async () => {
    const late = await book();
    await age(late);
    expect(await see(late)).toMatchObject({
      status: 'cancelled',
      canReportPayment: true,
    });
    await report(late).expect(201);
    expect((await see(late)).status).toBe('pending');
  });

  it('leaves a late notice for the business to refund if the hour was taken', async () => {
    const lost = await book(80);
    await age(lost);
    const other = await book(80);
    await report(lost).expect(201);
    await report(lost).expect(201);
    expect(await see(lost)).toMatchObject({
      status: 'cancelled',
      awaitsAnswer: true,
      canReportPayment: false,
    });
    expect((await tasks()).confirm).toMatchObject([{ id: lost.id }]);
    await http('delete', `/businesses/${businessId}`, owner.token).expect(409);

    await answer(lost, true).expect(201);
    expect(await see(lost)).toMatchObject({
      status: 'cancelled',
      awaitsAnswer: false,
      refundCents: lost.depositCents,
    });
    const after = await tasks();
    expect(after.confirm).toEqual([]);
    expect(after.refund).toMatchObject([{ id: lost.id }]);
    expect((await see(other)).status).toBe('pending');
  });

  it('closes a late notice if the money never arrived', async () => {
    const lost = await book(80);
    await age(lost);
    await book(80);
    await report(lost).expect(201);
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

  it('lets the business confirm a payment nobody reported', async () => {
    const booking = await book();
    await answer(booking, false).expect(409);
    await answer(booking, true).expect(201);
    expect(await see(booking)).toMatchObject({
      status: 'confirmed',
      paidCents: booking.depositCents,
    });
    await report(booking).expect(409);
  });

  it('keeps the deposit on a late cancellation and never lets it be undone as a collection', async () => {
    const booking = await book(3);
    await report(booking).expect(201);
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
    await report(booking).expect(201);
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
    await report(booking).expect(201);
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
    await report(plain).expect(409);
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
