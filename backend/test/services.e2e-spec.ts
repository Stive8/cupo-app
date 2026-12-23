import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { createActiveBusiness, registerOwner } from './utils/fixtures';

describe('Services (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates a service for the owner own business', async () => {
    const owner = await registerOwner(app);
    const businessId = await createActiveBusiness(app, owner.token);

    const res = await request(app.getHttpServer())
      .post('/services')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        businessId,
        name: 'Cancha 1h',
        durationMinutes: 60,
        priceCents: 5_000_000,
      })
      .expect(201);

    expect(res.body.data.priceCents).toBe(5_000_000);
    expect(res.body.data.currency).toBe('COP');
  });

  it.each([
    ['football_7', 201],
    ['football_10', 201],
    ['custom:Vóley playa', 201],
    ['football_40', 400],
    ['custom:', 400],
    ['custom:<b>hola</b>', 400],
    ['custom:Un nombre larguísimo que no cabe', 400],
    ['cualquiera', 400],
  ])('takes a court of type %s: %i', async (kind, status) => {
    const owner = await registerOwner(app);
    const businessId = await createActiveBusiness(app, owner.token);
    await request(app.getHttpServer())
      .post('/services')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        businessId,
        name: 'Otra',
        kind,
        durationMinutes: 60,
        priceCents: 5_000_000,
      })
      .expect(status);
  });

  it('forbids creating a service for a business owned by someone else', async () => {
    const ownerA = await registerOwner(app);
    const businessId = await createActiveBusiness(app, ownerA.token);

    const ownerB = await registerOwner(app);

    await request(app.getHttpServer())
      .post('/services')
      .set('Authorization', `Bearer ${ownerB.token}`)
      .send({
        businessId,
        name: 'Intento ajeno',
        durationMinutes: 60,
        priceCents: 1_000_000,
      })
      .expect(403);
  });

  it('lists active services of a business publicly', async () => {
    const owner = await registerOwner(app);
    const businessId = await createActiveBusiness(app, owner.token);

    await request(app.getHttpServer())
      .post('/services')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        businessId,
        name: 'Cancha 1h',
        durationMinutes: 60,
        priceCents: 5_000_000,
      })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get(`/services/business/${businessId}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThan(0);
  });
});
