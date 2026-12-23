import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/test-app';
import {
  bogotaDay,
  businessBody,
  createActiveBusiness,
  createService,
  newCustomer,
  registerOwner,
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
    const owner = await registerOwner(app);
    const businessId = await createActiveBusiness(app, owner.token, {
      depositPercentage,
    });
    const serviceId = await createService(app, owner.token, businessId, {
      priceCents: 5_000_000,
    });
    const customer = newCustomer();
    return { businessId, serviceId, customer };
  }

  it('creates a booking with the deposit calculated from the business percentage', async () => {
    const { serviceId, customer } = await setup(30);
    const startTime = turnIn(72);

    const res = await request(app.getHttpServer())
      .post('/bookings')
      .send({ ...customer, serviceIds: [serviceId], startTime })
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
      .send({ ...customer, serviceIds: [serviceId], startTime })
      .expect(201);

    const otherCustomer = newCustomer();
    await request(app.getHttpServer())
      .post('/bookings')
      .send({ ...otherCustomer, serviceIds: [serviceId], startTime })
      .expect(409);
  });

  it('cancels a booking outside the 24h window and frees the slot', async () => {
    const { businessId, serviceId, customer } = await setup();
    const startTime = turnIn(72);
    const booking = await request(app.getHttpServer())
      .post('/bookings')
      .send({ ...customer, serviceIds: [serviceId], startTime })
      .expect(201);

    const cancelRes = await request(app.getHttpServer())
      .post(`/bookings/link/${booking.body.data.link}/cancel`)
      .send({ refundCents: 0, keptCents: 0 })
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

  describe('canchas sin anticipo', () => {
    const http = () => request(app.getHttpServer());
    const sendCode = async (phone: string): Promise<string> =>
      (await http().post('/auth/phone/code').send({ phone }).expect(200)).body
        .data.testCode;

    it('la cancha elige no pedirlo al registrarse, o lo cambia después', async () => {
      const { token } = await registerOwner(app);
      const created = await http()
        .post('/businesses')
        .set('Authorization', `Bearer ${token}`)
        .send(businessBody({ depositPercentage: 0 }))
        .expect(201);
      expect(created.body.data.depositPercentage).toBe(0);

      for (const depositPercentage of [30, 0]) {
        const changed = await http()
          .patch(`/businesses/${created.body.data.id}`)
          .set('Authorization', `Bearer ${token}`)
          .send({ depositPercentage })
          .expect(200);
        expect(changed.body.data.depositPercentage).toBe(depositPercentage);
      }
    });

    it('reserva varios turnos con el código, los cambia y los cancela gratis el mismo día', async () => {
      const { serviceId, customer } = await setup(0);
      const body = {
        ...customer,
        serviceIds: [serviceId],
        startTime: turnIn(72),
        turns: 2,
        totalCents: 10_000_000,
      };
      await http().post('/bookings').send(body).expect(400);
      const code = await sendCode(customer.customerPhone);
      const res = await http()
        .post('/bookings')
        .send({ ...body, code })
        .expect(201);
      const { link, ...booking } = res.body.data;
      expect(booking).toMatchObject({
        status: 'confirmed',
        depositCents: 0,
        totalCents: 10_000_000,
      });

      // Menos de 24 horas antes también se puede: no hay anticipo que cuidar.
      // Son dos turnos: a las 11 p. m. pasarían al día siguiente, a cualquier hora que corra.
      const [first, last] = [4, 5, 6, 7]
        .filter((h) => bogotaDay(turnIn(h)) === bogotaDay(turnIn(h + 1)))
        .map(turnIn);
      for (const startTime of [first, last]) {
        await http()
          .post(`/bookings/link/${link}/reschedule`)
          .send({ serviceId, startTime })
          .expect(201);
      }
      const seen = await http().get(`/bookings/link/${link}`).expect(200);
      expect(seen.body.data).toMatchObject({
        startTime: last,
        paidCents: 0,
        balanceCents: 10_000_000,
        canCancel: true,
        cancelKeptCents: 0,
      });
      await http()
        .post(`/bookings/link/${link}/cancel`)
        .send({ refundCents: 0, keptCents: 0 })
        .expect(201);
    });

    it('un celular no pasa de 3 reservas próximas en el mismo negocio', async () => {
      const { businessId, serviceId, customer } = await setup(0);
      await app.get(DataSource).query(
        `INSERT INTO bookings (business_id, service_id, customer_name, customer_phone, start_time, end_time, status, total_cents, deposit_cents)
         SELECT $1, $2, 'x', $3, now() + n * interval '1 day', now() + n * interval '1 day' + interval '1 hour', 'confirmed', 100, 0
         FROM generate_series(10, 12) n`,
        [businessId, serviceId, customer.customerPhone],
      );
      const code = await sendCode(customer.customerPhone);
      await http()
        .post('/bookings')
        .send({
          ...customer,
          serviceIds: [serviceId],
          startTime: turnIn(72),
          code,
        })
        .expect(409);
    });
  });
});
