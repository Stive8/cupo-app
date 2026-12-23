import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import {
  bogotaDay,
  createActiveBusiness,
  createService,
  registerAndLogin,
  simulatePayment,
  turnIn,
} from './utils/fixtures';

describe('Bookings (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function setup(depositPercentage?: number) {
    const owner = await registerAndLogin(app, 'business_owner');
    const businessId = await createActiveBusiness(app, owner.token, {
      depositPercentage,
    });
    const serviceId = await createService(app, owner.token, businessId, {
      priceCents: 5_000_000,
    });
    const customer = await registerAndLogin(app, 'customer');
    return { owner, businessId, serviceId, customer };
  }

  it('creates a booking with the deposit calculated from the business percentage', async () => {
    const { serviceId, customer } = await setup(30);
    const startTime = turnIn(72);

    const res = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ serviceId, startTime })
      .expect(201);

    expect(res.body.data.totalCents).toBe(5_000_000);
    expect(res.body.data.depositCents).toBe(1_500_000);
    expect(res.body.data.status).toBe('pending');
  });

  it('rejects booking the same turn twice', async () => {
    const { serviceId, customer } = await setup();
    const startTime = turnIn(72);

    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ serviceId, startTime })
      .expect(201);

    const otherCustomer = await registerAndLogin(app, 'customer');
    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${otherCustomer.token}`)
      .send({ serviceId, startTime })
      .expect(409);
  });

  it('forbids a business_owner from creating a booking', async () => {
    const { serviceId, owner } = await setup();
    const startTime = turnIn(72);

    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ serviceId, startTime })
      .expect(403);
  });

  it('cancels a booking outside the 24h window and frees the slot', async () => {
    const { businessId, serviceId, customer } = await setup();
    const startTime = turnIn(72);
    const booking = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ serviceId, startTime })
      .expect(201);

    const cancelRes = await request(app.getHttpServer())
      .post(`/bookings/${booking.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(201);
    expect(cancelRes.body.data.status).toBe('cancelled');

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

  it('rejects cancelling a paid booking inside the 24h window', async () => {
    const { serviceId, customer } = await setup();
    const startTime = turnIn(2);
    const booking = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ serviceId, startTime })
      .expect(201);

    await simulatePayment(app, customer.token, booking.body.data.id);

    await request(app.getHttpServer())
      .post(`/bookings/${booking.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(400);
  });

  it('forbids cancelling someone else booking', async () => {
    const { serviceId, customer } = await setup();
    const startTime = turnIn(72);
    const booking = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ serviceId, startTime })
      .expect(201);

    const otherCustomer = await registerAndLogin(app, 'customer');
    await request(app.getHttpServer())
      .post(`/bookings/${booking.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${otherCustomer.token}`)
      .expect(403);
  });
});
