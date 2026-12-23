import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import {
  bogotaDay,
  createActiveBusiness,
  createBooking,
  createService,
  newCustomer,
  registerOwner,
  turnIn,
} from './utils/fixtures';
import { buildWompiEvent } from './utils/wompi';

describe('Payments (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function setupPendingBooking() {
    const owner = await registerOwner(app);
    const businessId = await createActiveBusiness(app, owner.token);
    const serviceId = await createService(app, owner.token, businessId, {
      priceCents: 5_000_000,
    });
    const customer = newCustomer();
    const startTime = turnIn(72);
    const booking = await createBooking(app, customer, serviceId, startTime);
    return { owner, businessId, serviceId, customer, startTime, booking };
  }

  it('initiates a payment and returns a reference with an integrity signature', async () => {
    const { booking } = await setupPendingBooking();

    const res = await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(201);

    expect(res.body.data.reference).toBeDefined();
    expect(res.body.data.amountCents).toBe(booking.depositCents);
    expect(res.body.data.integritySignature).toHaveLength(64);
  });

  it('re-initiating a payment while one is still pending returns the same reference (idempotent)', async () => {
    const { booking } = await setupPendingBooking();

    const first = await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(201);

    const second = await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(201);

    expect(second.body.data.reference).toBe(first.body.data.reference);
    expect(second.body.data.integritySignature).toBe(
      first.body.data.integritySignature,
    );
  });

  it('rejects initiating a new payment once one is already approved', async () => {
    const { booking } = await setupPendingBooking();
    const payment = await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(201);

    const event = buildWompiEvent({
      reference: payment.body.data.reference,
      status: 'APPROVED',
      amountCents: booking.depositCents,
    });
    await request(app.getHttpServer())
      .post('/payments/webhook')
      .send(event)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(409);
  });

  it('rejects a webhook with an invalid signature', async () => {
    const { booking } = await setupPendingBooking();
    const payment = await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(201);

    const event = buildWompiEvent({
      reference: payment.body.data.reference,
      status: 'APPROVED',
      amountCents: booking.depositCents,
      secret: 'wrong_secret',
    });

    await request(app.getHttpServer())
      .post('/payments/webhook')
      .send(event)
      .expect(401);
  });

  it('approves a payment and confirms the booking', async () => {
    const { owner, businessId, booking } = await setupPendingBooking();
    const payment = await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(201);

    const event = buildWompiEvent({
      reference: payment.body.data.reference,
      status: 'APPROVED',
      amountCents: booking.depositCents,
    });

    await request(app.getHttpServer())
      .post('/payments/webhook')
      .send(event)
      .expect(200);

    const bookings = await request(app.getHttpServer())
      .get(`/bookings/business/${businessId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const updated = bookings.body.data.find(
      (b: { id: string }) => b.id === booking.id,
    );
    expect(updated.status).toBe('confirmed');

    const paymentStatus = await request(app.getHttpServer())
      .get(`/payments/booking/${booking.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(paymentStatus.body.data.status).toBe('approved');

    // Re-delivering the same event must be a no-op (idempotent webhook).
    await request(app.getHttpServer())
      .post('/payments/webhook')
      .send(event)
      .expect(200);
    const paymentStatusAfterRetry = await request(app.getHttpServer())
      .get(`/payments/booking/${booking.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(paymentStatusAfterRetry.body.data.status).toBe('approved');
  });

  it('declines a payment, cancels the booking and frees the slot', async () => {
    const { owner, booking, startTime, businessId, serviceId } =
      await setupPendingBooking();
    const payment = await request(app.getHttpServer())
      .post(`/payments/link/${booking.link}`)
      .expect(201);

    const event = buildWompiEvent({
      reference: payment.body.data.reference,
      status: 'DECLINED',
      amountCents: booking.depositCents,
    });

    await request(app.getHttpServer())
      .post('/payments/webhook')
      .send(event)
      .expect(200);

    const bookings = await request(app.getHttpServer())
      .get(`/bookings/business/${businessId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const updated = bookings.body.data.find(
      (b: { id: string }) => b.id === booking.id,
    );
    expect(updated.status).toBe('cancelled');

    const free = await request(app.getHttpServer())
      .get(`/agenda/${businessId}/free`)
      .query({ from: bogotaDay(startTime), days: 2 })
      .expect(200);
    const turns = free.body.data.find(
      (s: { serviceId: string }) => s.serviceId === serviceId,
    ).turns;
    expect(
      turns.some((t: { startTime: string }) => t.startTime === startTime),
    ).toBe(true);
  });

  it('hides the payment from other businesses', async () => {
    const { booking } = await setupPendingBooking();
    const stranger = await registerOwner(app);
    await request(app.getHttpServer())
      .get(`/payments/booking/${booking.id}`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(403);
  });
});
