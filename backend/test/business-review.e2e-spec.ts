import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { EmailService, type Email } from '../src/notifications/email.service';
import { createTestApp } from './utils/test-app';
import {
  businessBody,
  createBooking,
  newCustomer,
  registerOwner,
  TestUser,
  turnIn,
} from './utils/fixtures';

const ACCOUNT = { holder: 'Marta Ruiz', nequi: '3001234567', breb: null };

describe('Checking that a business is real (e2e)', () => {
  let app: INestApplication;
  let owner: TestUser;
  let admin: TestUser;
  let id: string;
  let serviceId: string;
  const emails: Email[] = [];

  const http = (
    method: 'get' | 'post' | 'patch',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const review = (body: object, token = admin.token) =>
    http('post', `/businesses/admin/${id}/review`, token).send(body);
  const mine = async () =>
    (await http('get', '/businesses/me', owner.token).expect(200)).body.data[0];
  const isListed = async () =>
    (await http('get', '/businesses').expect(200)).body.data.some(
      (each: { id: string }) => each.id === id,
    );

  beforeAll(async () => {
    app = await createTestApp({ approvesBusinesses: false });
    await app.listen(0);
    const service = app.get(EmailService);
    jest.spyOn(service, 'canSend').mockReturnValue(true);
    jest.spyOn(service, 'send').mockImplementation((email) => {
      emails.push(email);
      return Promise.resolve();
    });
    admin = await registerOwner(app);
    await app
      .get<DataSource>(getDataSourceToken())
      .query(`UPDATE users SET role = 'admin' WHERE id = $1`, [admin.userId]);
    const login = await http('post', '/auth/login').send({
      email: admin.email,
      password: 'password123',
    });
    admin.token = login.body.data.accessToken;
  });

  afterAll(async () => {
    await app
      .get<DataSource>(getDataSourceToken())
      .query(`UPDATE users SET role = 'business_owner' WHERE id = $1`, [
        admin.userId,
      ]);
    await app.close();
  });

  beforeEach(async () => {
    owner = await registerOwner(app);
    emails.length = 0;
    const res = await http('post', '/businesses', owner.token)
      .send({ ...businessBody(), directPayment: ACCOUNT })
      .expect(201);
    ({ id } = res.body.data);
    serviceId = res.body.data.services[0].id;
  });

  it('nobody can find or book it until it is approved, but its team can use it', async () => {
    expect(await mine()).toMatchObject({ status: 'pending', reviewNote: null });
    expect(await isListed()).toBe(false);
    await http('get', `/businesses/${id}`).expect(404);
    await http('post', '/bookings')
      .send({
        ...newCustomer(),
        serviceIds: [serviceId],
        startTime: turnIn(30),
      })
      .expect(404);
    await http('post', `/bookings/business/${id}`, owner.token)
      .send({ serviceId, startTime: turnIn(31), customerName: 'Vecino' })
      .expect(201);
    expect(emails.some(({ to }) => to === admin.email)).toBe(true);

    await review({ status: 'active' }).expect(201);
    expect(await isListed()).toBe(true);
    await createBooking(app, newCustomer(), serviceId, turnIn(30));
    expect(emails.at(-1)!.to).toBe(owner.email);
  });

  it('tells the owner what is missing, and they send it again', async () => {
    await review({ status: 'pending' }).expect(400);
    await review({ status: 'pending', note: '  ' }).expect(400);
    await review({
      status: 'pending',
      note: 'La dirección no existe',
    }).expect(201);
    expect((await mine()).reviewNote).toBe('La dirección no existe');
    expect(emails.at(-1)).toMatchObject({ to: owner.email });
    expect(emails.at(-1)!.text).toContain('La dirección no existe');

    await http('post', `/businesses/${id}/publish`, owner.token).expect(201);
    // Pedirlo otra vez no lo publica solo.
    expect(await mine()).toMatchObject({ status: 'pending', reviewNote: null });
    expect(await isListed()).toBe(false);
  });

  it('suspends it without touching the bookings already made', async () => {
    await review({ status: 'active' }).expect(201);
    const booking = await createBooking(
      app,
      newCustomer(),
      serviceId,
      turnIn(40),
    );
    await review({ status: 'suspended', note: 'No existe' }).expect(201);
    expect(await isListed()).toBe(false);
    const seen = await http('get', `/bookings/link/${booking.link}`).expect(
      200,
    );
    expect(seen.body.data.status).toBe('pending');
    await http('post', `/businesses/${id}/publish`, owner.token).expect(403);
    expect((await mine()).reviewNote).toBe('No existe');
  });

  it('has to be checked again if it becomes another place', async () => {
    await review({ status: 'active' }).expect(201);
    const reviewedAt = async () =>
      (await http('get', `/businesses/${id}`).expect(200)).body.data.reviewedAt;
    await http('patch', `/businesses/${id}`, owner.token)
      .send({ name: 'Cancha de prueba', depositPercentage: 50 })
      .expect(200);
    expect(await reviewedAt()).not.toBeNull();
    await http('patch', `/businesses/${id}`, owner.token)
      .send({ address: 'Calle 99 # 1-1' })
      .expect(200);
    expect(await reviewedAt()).toBeNull();
  });

  it('is decided only by whoever runs Reservanza, and the reason stays private', async () => {
    await review({ status: 'active' }, owner.token).expect(403);
    await review({ status: 'active' }).expect(201);
    for (const path of ['/businesses', `/businesses/${id}`]) {
      const res = await http('get', path).expect(200);
      expect(JSON.stringify(res.body)).not.toContain('reviewNote');
    }
    const list = await http('get', '/premium/admin', admin.token).expect(200);
    expect(
      list.body.data.find((each: { id: string }) => each.id === id),
    ).toMatchObject({ status: 'active', address: 'Calle 1 # 2-3' });
  });
});
