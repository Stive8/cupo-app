import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/test-app';
import {
  businessBody,
  createActiveBusiness,
  registerAndLogin,
  uniqueEmail,
} from './utils/fixtures';

describe('Businesses (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects a customer creating a business', async () => {
    const customer = await registerAndLogin(app, 'customer');

    await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${customer.token}`)
      .send(businessBody())
      .expect(403);
  });

  it('publishes a new sports_field business with its courts and a 30% deposit by default', async () => {
    const owner = await registerAndLogin(app, 'business_owner');

    const res = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${owner.token}`)
      .send(businessBody({ cityCode: '76001' }))
      .expect(201);

    expect(res.body.data.vertical).toBe('sports_field');
    expect(res.body.data.status).toBe('active');
    expect(res.body.data.city).toBe('Cali');
    expect(res.body.data.services).toHaveLength(1);
    expect(res.body.data.depositPercentage).toBe(30);
  });

  it('finds published businesses by city', async () => {
    const owner = await registerAndLogin(app, 'business_owner');
    const businessId = await createActiveBusiness(app, owner.token, {
      cityCode: '05001',
    });

    const res = await request(app.getHttpServer())
      .get('/businesses')
      .query({ cityCode: '05001' })
      .expect(200);

    expect(res.body.data.some((b: { id: string }) => b.id === businessId)).toBe(
      true,
    );
    expect(
      res.body.data.every((b: { city: string }) => b.city === 'Medellín'),
    ).toBe(true);
  });

  it('does not expose a pending (unpublished) business via the public GET by id', async () => {
    const owner = await registerAndLogin(app, 'business_owner');
    const businessId = await createActiveBusiness(app, owner.token);
    await app
      .get<DataSource>(getDataSourceToken())
      .query(`UPDATE businesses SET status = 'pending' WHERE id = $1`, [
        businessId,
      ]);

    await request(app.getHttpServer())
      .get(`/businesses/${businessId}`)
      .expect(404);
  });

  it('lets the owner update their own business deposit percentage', async () => {
    const owner = await registerAndLogin(app, 'business_owner');
    const businessId = await createActiveBusiness(app, owner.token);

    const res = await request(app.getHttpServer())
      .patch(`/businesses/${businessId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ depositPercentage: 50 })
      .expect(200);

    expect(res.body.data.depositPercentage).toBe(50);
  });

  it('forbids another owner from updating a business they do not own', async () => {
    const owner = await registerAndLogin(app, 'business_owner');
    const businessId = await createActiveBusiness(app, owner.token);

    const otherOwner = await registerAndLogin(app, 'business_owner', {
      email: uniqueEmail('other-owner'),
    });

    await request(app.getHttpServer())
      .patch(`/businesses/${businessId}`)
      .set('Authorization', `Bearer ${otherOwner.token}`)
      .send({ depositPercentage: 99 })
      .expect(403);
  });
});
