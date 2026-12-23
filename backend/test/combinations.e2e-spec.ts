import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { workdayOf } from '../src/businesses/schedule';
import { atMinute } from '../src/common/time';
import { NotificationsService } from '../src/notifications/notifications.service';
import { createTestApp } from './utils/test-app';
import {
  at,
  businessBody,
  createBooking,
  newCustomer,
  registerOwner,
  TestBooking,
  TestCustomer,
  TestUser,
  turnIn,
} from './utils/fixtures';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const PRICE = 5_000_000;
const ACCOUNT = { holder: 'Marta Ruiz', nequi: '300 123 4567', breb: null };

/** Reglas que por separado funcionan y juntas se podían contradecir. */
describe('Rules that meet each other (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let owner: TestUser;

  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  const open = async (overrides: object = {}) => {
    const res = await http('post', '/businesses', owner.token)
      .send({ ...businessBody(), ...overrides })
      .expect(201);
    return {
      id: res.body.data.id as string,
      serviceId: res.body.data.services[0].id as string,
    };
  };

  const report = ({ link }: TestBooking) =>
    http('post', `/payments/link/${link}/report`);

  /** Pasa una reserva a otra hora, sin las reglas de la app. */
  const setStart = (id: string, start: Date) =>
    db.query(
      `UPDATE bookings SET start_time = $2::timestamptz, end_time = $2::timestamptz + interval '1 hour' WHERE id = $1`,
      [id, start.toISOString()],
    );

  const bookWithCode = async (
    customer: TestCustomer,
    serviceId: string,
    startTime: string,
  ) => {
    const sent = await http('post', '/auth/phone/code')
      .send({ phone: customer.customerPhone })
      .expect(200);
    // Los códigos se piden cada minuto: se envejece para poder pedir otro.
    await db.query(
      `UPDATE phone_codes SET created_at = created_at - interval '2 minutes' WHERE phone = $1`,
      [customer.customerPhone],
    );
    return http('post', '/bookings').send({
      ...customer,
      serviceIds: [serviceId],
      startTime,
      code: sent.body.data.testCode,
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    db = app.get<DataSource>(getDataSourceToken());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    owner = await registerOwner(app);
  });

  it('does not block a phone forever when a business never answers', async () => {
    const { serviceId } = await open({ directPayment: ACCOUNT });
    const customer = newCustomer();
    for (const hours of [30, 34, 38]) {
      const booking = await createBooking(
        app,
        customer,
        serviceId,
        turnIn(hours),
      );
      await report(booking).expect(201);
      await setStart(booking.id, new Date(Date.now() - hours * HOUR));
    }
    await createBooking(app, customer, serviceId, turnIn(50));
  });

  it('keeps the limit while those hours have not passed', async () => {
    const { serviceId } = await open({ directPayment: ACCOUNT });
    const customer = newCustomer();
    for (const hours of [30, 31, 32]) {
      await report(
        await createBooking(app, customer, serviceId, turnIn(hours)),
      ).expect(201);
    }
    const res = await http('post', '/bookings')
      .send({ ...customer, serviceIds: [serviceId], startTime: turnIn(50) })
      .expect(409);
    expect(res.body.message).toContain('confirme');
  });

  it('does not let a verified phone be swapped for one nobody checked', async () => {
    const { serviceId } = await open({ depositPercentage: 0 });
    const customer = newCustomer();
    const res = await bookWithCode(customer, serviceId, at(3, 10));
    expect(res.status).toBe(201);
    await http('post', `/bookings/link/${res.body.data.link}/phone`)
      .send({ customerPhone: newCustomer().customerPhone })
      .expect(409);
  });

  it('counts as a visit only what the business confirmed', async () => {
    const { id, serviceId } = await open({ directPayment: ACCOUNT });
    await http('post', `/premium/business/${id}/trial`, owner.token).expect(
      201,
    );
    const customer = newCustomer();
    for (const days of [40, 50]) {
      const booking = await createBooking(
        app,
        customer,
        serviceId,
        turnIn(days),
      );
      await report(booking).expect(201);
      await setStart(booking.id, new Date(Date.now() - days * DAY));
    }
    const get = async (path: string) =>
      (
        await http(
          'get',
          `/bookings/business/${id}/${path}`,
          owner.token,
        ).expect(200)
      ).body.data;
    expect(await get('lapsed')).toEqual([]);
    expect(await get('customers')).toEqual([]);
  });

  it('puts the money of the small hours in the night it belongs to', async () => {
    // Abre desde el mediodía y cierra a las 3 a. m.
    const hours = Array.from({ length: 7 }, () => ({
      open: 12 * 60,
      close: 27 * 60,
    }));
    const { id, serviceId } = await open({ openingHours: hours });
    await http('post', `/premium/business/${id}/trial`, owner.token).expect(
      201,
    );
    const { data } = (
      await http('post', `/bookings/business/${id}`, owner.token)
        .send({ customerName: 'Ana', serviceId, startTime: at(2, 13) })
        .expect(201)
    ).body;
    await http('post', `/payments/booking/${data.id}/collect`, owner.token)
      .send({ provider: 'cash' })
      .expect(201);
    // La 1 a. m. del 1 de noviembre todavía es la noche del 31 de octubre.
    const late = atMinute('2026-11-01', 60);
    await setStart(data.id, late);
    await db.query(`UPDATE payments SET paid_at = $2 WHERE booking_id = $1`, [
      data.id,
      late,
    ]);
    const month = async (name: string) =>
      (
        await http(
          'get',
          `/accounts/${id}/report?month=${name}`,
          owner.token,
        ).expect(200)
      ).body.data;
    expect(await month('2026-10')).toMatchObject({
      inCents: PRICE,
      places: [{ bookings: 1, soldCents: PRICE }],
    });
    expect(await month('2026-11')).toMatchObject({
      inCents: 0,
      places: [],
      previous: { month: '2026-10', inCents: PRICE },
    });

    const summary = (
      await http('get', `/accounts/${id}?period=day`, owner.token).expect(200)
    ).body.data;
    expect(summary.to).toBe(
      workdayOf(
        {
          openingHours: hours,
          nightStartsAt: null,
          hasHolidayHours: false,
          holidayHours: null,
        },
        new Date(),
      ),
    );
  });

  it('does not add a second booking in a week that was moved', async () => {
    const { id, serviceId } = await open();
    await http('post', `/premium/business/${id}/trial`, owner.token).expect(
      201,
    );
    const { data: base } = (
      await http('post', `/bookings/business/${id}`, owner.token)
        .send({ customerName: 'Grupo', serviceId, startTime: at(2, 10) })
        .expect(201)
    ).body;
    const repeat = (weeks: number) =>
      http('post', `/bookings/${base.id}/repeat`, owner.token).send({ weeks });
    await repeat(4).expect(201);
    const [, second] = await db.query(
      `SELECT id, start_time FROM bookings WHERE business_id = $1 ORDER BY start_time`,
      [id],
    );
    await http('post', `/bookings/${second.id}/reschedule`, owner.token)
      .send({
        serviceId,
        startTime: new Date(+second.start_time + DAY).toISOString(),
      })
      .expect(201);
    const { booked } = (await repeat(8).expect(201)).body.data;
    expect(booked).toHaveLength(4);
    expect(booked[0]).toBe(
      new Date(Date.parse(base.startTime) + 5 * WEEK).toISOString(),
    );
  });

  it('asks for no deposit while nobody could receive it', async () => {
    const config = app.get(ConfigService);
    const get = config.get.bind(config) as (key: string) => unknown;
    const spy = jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) =>
        key.startsWith('WOMPI_') ? '' : get(key),
      );
    try {
      const { id, serviceId } = await open({ depositPercentage: 30 });
      const deposit = async () =>
        (await http('get', `/businesses/${id}`).expect(200)).body.data
          .depositPercentage;
      const book = (hours: number, code?: string) =>
        http('post', '/bookings').send({
          ...customer,
          serviceIds: [serviceId],
          startTime: turnIn(hours),
          totalCents: PRICE,
          code,
        });
      const customer = newCustomer();
      expect(await deposit()).toBe(0);
      await book(50).expect(400);
      const sent = await http('post', '/auth/phone/code')
        .send({ phone: customer.customerPhone })
        .expect(200);
      const firm = await book(50, sent.body.data.testCode).expect(201);
      expect(firm.body.data).toMatchObject({
        status: 'confirmed',
        depositCents: 0,
      });

      // Al poner la cuenta vuelve a pedirse lo que había elegido.
      await http('patch', `/businesses/${id}`, owner.token)
        .send({ directPayment: ACCOUNT })
        .expect(200);
      expect(await deposit()).toBe(30);
      const paid = await book(60).expect(201);
      expect(paid.body.data).toMatchObject({
        status: 'pending',
        depositCents: (PRICE * 30) / 100,
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('writes to the phone of the business when the owner left none', async () => {
    const { serviceId } = await open({ phone: '+573009998877' });
    const service = app.get(NotificationsService);
    const send = jest.spyOn(service, 'sendWhatsApp').mockResolvedValue();
    const booking = await createBooking(
      app,
      newCustomer(),
      serviceId,
      turnIn(50),
    );
    await http('post', `/payments/link/${booking.link}/simulate`)
      .send({ outcome: 'approved' })
      .expect(201);
    // Van por tandas, y otras pruebas dejan mensajes en la fila.
    const sent = () => send.mock.calls.map(([phone]) => phone);
    for (let i = 0; i < 20 && !sent().includes('+573009998877'); i++) {
      await service.dispatchPending();
    }
    const phones = sent();
    send.mockRestore();
    expect(phones).toContain('+573009998877');
  });

  it('shows a waiting payment in "Mis reservas" from another phone', async () => {
    const { serviceId } = await open({ directPayment: ACCOUNT });
    const customer = newCustomer();
    const booking = await createBooking(app, customer, serviceId, turnIn(50));
    const code = await http('post', '/auth/phone/code').send({
      phone: customer.customerPhone,
    });
    const login = await http('post', '/auth/phone/verify')
      .send({ phone: customer.customerPhone, code: code.body.data.testCode })
      .expect(200);
    const [mine] = (
      await http('get', '/bookings/me', login.body.data.accessToken).expect(200)
    ).body.data;
    expect(mine).toMatchObject({ id: booking.id, canReportPayment: true });
    await report(mine).expect(201);
    const [after] = (
      await http('get', '/bookings/me', login.body.data.accessToken).expect(200)
    ).body.data;
    expect(after).toMatchObject({ canReportPayment: false, canCancel: false });
  });

  it('does not remove the account while someone is about to pay there', async () => {
    const { id, serviceId } = await open({ directPayment: ACCOUNT });
    const booking = await createBooking(
      app,
      newCustomer(),
      serviceId,
      turnIn(50),
    );
    await http('post', `/payments/link/${booking.link}`).expect(201);
    await http('patch', `/businesses/${id}`, owner.token)
      .send({ directPayment: null })
      .expect(409);
    await report(booking).expect(201);
    // Lo que queda es responder si llegó, y para eso no hace falta la cuenta.
    await http('patch', `/businesses/${id}`, owner.token)
      .send({ directPayment: null })
      .expect(200);
    await http('post', `/payments/booking/${booking.id}/answer`, owner.token)
      .send({ received: true })
      .expect(201);
  });
});
