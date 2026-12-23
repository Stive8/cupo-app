import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import {
  loginByPhone,
  newCustomer,
  registerOwner,
  TEST_PASSWORD,
  uniqueEmail,
} from './utils/fixtures';

describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers a business owner and returns an access token', async () => {
    const email = uniqueEmail('owner');
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email,
        password: TEST_PASSWORD,
        fullName: 'Dueño Test',
        role: 'business_owner',
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.role).toBe('business_owner');
  });

  it('rejects registering with the admin role', async () => {
    const email = uniqueEmail('admin');
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email,
        password: TEST_PASSWORD,
        fullName: 'Hacker',
        role: 'admin',
      })
      .expect(400);

    expect(res.body.success).toBe(false);
  });

  it('does not register customers: they use their phone', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: uniqueEmail('customer'),
        password: TEST_PASSWORD,
        fullName: 'Cliente',
        role: 'customer',
      })
      .expect(400);
  });

  it('rejects registering a duplicate email', async () => {
    const email = uniqueEmail('dup');
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email,
        password: TEST_PASSWORD,
        fullName: 'Uno',
        role: 'business_owner',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email,
        password: TEST_PASSWORD,
        fullName: 'Dos',
        role: 'business_owner',
      })
      .expect(409);
  });

  it('logs in with correct credentials', async () => {
    const email = uniqueEmail('login');
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email,
        password: TEST_PASSWORD,
        fullName: 'Login Test',
        role: 'business_owner',
      })
      .expect(201);

    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: TEST_PASSWORD })
      .expect(200);

    expect(res.body.data.accessToken).toBeDefined();
  });

  it('rejects login with wrong password', async () => {
    const email = uniqueEmail('wrongpass');
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email,
        password: TEST_PASSWORD,
        fullName: 'Wrong Pass',
        role: 'business_owner',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'incorrecta' })
      .expect(401);
  });

  it('rejects a protected route without a token', async () => {
    await request(app.getHttpServer()).get('/businesses/me').expect(401);
  });

  it('allows a public route without a token', async () => {
    await request(app.getHttpServer()).get('/businesses').expect(200);
  });

  it('keeps a business signed in for 30 days, and a customer for one', async () => {
    const days = (token: string) => {
      const { iat, exp } = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString(),
      ) as { iat: number; exp: number };
      return (exp - iat) / 86_400;
    };
    const owner = await registerOwner(app);
    expect(days(owner.token)).toBe(30);
    const customer = await loginByPhone(app, newCustomer().customerPhone);
    expect(days(customer.token)).toBe(1);
  });
});
