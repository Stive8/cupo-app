import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { addMonths } from '../src/common/time';
import { createTestApp } from './utils/test-app';
import {
  at,
  bogotaDay,
  createActiveBusiness,
  newCustomer,
  registerOwner,
  TEST_PASSWORD,
  TestUser,
  uniqueEmail,
} from './utils/fixtures';

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const PRICE = 5_000_000;

describe('Reservanza Premium (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let owner: TestUser;
  let businessId: string;
  let serviceId: string;

  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token: string = owner.token,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`);

  const startTrial = () =>
    http('post', `/premium/business/${businessId}/trial`).expect(201);

  const servicesOf = async (id: string) =>
    (await http('get', `/services/business/${id}`).expect(200)).body.data;

  const book = async (startTime: string, extra: object = {}) =>
    (
      await http('post', `/bookings/business/${businessId}`)
        .send({ ...newCustomer(), serviceId, startTime, ...extra })
        .expect(201)
    ).body.data as { id: string; startTime: string };

  /** Pasa una reserva a otra fecha ya cumplida, sin las reglas de la app. */
  const setPast = (id: string, start: Date) =>
    db.query(
      `UPDATE bookings SET start_time = $2::timestamptz, end_time = $2::timestamptz + interval '1 hour', status = 'completed' WHERE id = $1`,
      [id, start.toISOString()],
    );

  const newAdmin = async () => {
    const admin = await registerOwner(app);
    await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [
      admin.userId,
    ]);
    return admin;
  };

  const inviteStaff = async () => {
    const { token } = (
      await http('post', `/team/business/${businessId}`)
        .send({ name: 'Encargado' })
        .expect(201)
    ).body.data;
    const res = await request(app.getHttpServer())
      .post(`/team/invitations/${token}/accept`)
      .send({ email: uniqueEmail('staff'), password: TEST_PASSWORD });
    return res.body.data.accessToken as string;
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
    businessId = await createActiveBusiness(app, owner.token);
    [{ id: serviceId }] = await servicesOf(businessId);
  });

  describe('plan', () => {
    it('starts free, and the trial works only once even with two taps', async () => {
      const before = await http('get', `/premium/business/${businessId}`);
      expect(before.body.data).toMatchObject({
        until: null,
        canTry: true,
        priceCents: 1_990_000,
      });

      const taps = await Promise.all([
        http('post', `/premium/business/${businessId}/trial`),
        http('post', `/premium/business/${businessId}/trial`),
      ]);
      expect(taps.map(({ status }) => status).sort()).toEqual([201, 409]);

      const mine = await http('get', '/businesses/me').expect(200);
      const days =
        (Date.parse(mine.body.data[0].premiumUntil) - Date.now()) / DAY;
      expect(days).toBeGreaterThan(29.9);
      expect(days).toBeLessThanOrEqual(30);
    });

    it('goes back to free when it ends, without a second trial', async () => {
      await startTrial();
      await db.query(
        `UPDATE premium_grants SET ends_at = now() - interval '1 minute' WHERE business_id = $1`,
        [businessId],
      );
      const res = await http('get', `/premium/business/${businessId}`);
      expect(res.body.data).toMatchObject({ until: null, canTry: false });
      await http('post', `/premium/business/${businessId}/trial`).expect(409);
      await http('get', `/bookings/business/${businessId}/lapsed`).expect(403);
      await book(at(2, 10));
    });

    it('is private to its owner', async () => {
      const other = await registerOwner(app);
      await http('get', `/premium/business/${businessId}`, other.token).expect(
        403,
      );
      await http(
        'post',
        `/premium/business/${businessId}/trial`,
        other.token,
      ).expect(403);
      const staff = await inviteStaff();
      await http('get', `/premium/business/${businessId}`, staff).expect(403);
    });
  });

  describe('admin', () => {
    it('is closed to owners and nobody can register as admin', async () => {
      await http('get', '/premium/admin').expect(403);
      await http('post', `/premium/admin/${businessId}`)
        .send({ kind: 'paid', months: 1 })
        .expect(403);
      await http('delete', `/premium/admin/${businessId}/last`).expect(403);
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: uniqueEmail('admin'),
          password: TEST_PASSWORD,
          fullName: 'Intruso',
          role: 'admin',
        })
        .expect(400);
    });

    it('adds months after what is left, and undoes only the last one', async () => {
      const admin = await newAdmin();
      const trial = (await startTrial()).body.data;
      const paid = await http(
        'post',
        `/premium/admin/${businessId}`,
        admin.token,
      )
        .send({ kind: 'paid', months: 2 })
        .expect(201);
      expect(paid.body.data.until).toBe(
        addMonths(new Date(trial.until), 2).toISOString(),
      );
      const [grant] = await db.query(
        `SELECT amount_cents, created_by FROM premium_grants WHERE business_id = $1 AND kind = 'paid'`,
        [businessId],
      );
      expect(grant).toEqual({
        amount_cents: 3_980_000,
        created_by: admin.userId,
      });

      // Un dueño que borró su cuenta no puede tumbar la lista.
      const gone = await registerOwner(app);
      await createActiveBusiness(app, gone.token);
      await db.query(`UPDATE users SET deleted_at = now() WHERE id = $1`, [
        gone.userId,
      ]);
      const list = await http('get', '/premium/admin', admin.token).expect(200);
      expect(
        list.body.data.find((b: { id: string }) => b.id === businessId),
      ).toMatchObject({ kind: 'paid', usedTrial: true });

      const undone = await http(
        'delete',
        `/premium/admin/${businessId}/last`,
        admin.token,
      ).expect(200);
      expect(undone.body.data.until).toBe(trial.until);
    });

    it('rejects a trial or odd months given by hand', async () => {
      const admin = await newAdmin();
      for (const body of [
        { kind: 'trial', months: 1 },
        { kind: 'paid', months: 0 },
        { kind: 'paid', months: 13 },
      ]) {
        await http('post', `/premium/admin/${businessId}`, admin.token)
          .send(body)
          .expect(400);
      }
    });

    it('can still run a business of their own', async () => {
      const admin = await newAdmin();
      await createActiveBusiness(app, admin.token);
      const mine = await http('get', '/businesses/me', admin.token).expect(200);
      expect(mine.body.data).toHaveLength(1);
      // Ser administrador no abre los negocios de otros.
      await http(
        'get',
        `/accounts/${businessId}?period=day`,
        admin.token,
      ).expect(403);
    });
  });

  describe('fixed weekly hour', () => {
    const repeat = (id: string, weeks = 4, token?: string) =>
      http('post', `/bookings/${id}/repeat`, token).send({ weeks });

    it('needs Premium', async () => {
      const { id } = await book(at(2, 10));
      await repeat(id).expect(403);
    });

    it('books the same hour each week and skips the busy ones', async () => {
      await startTrial();
      const base = await book(at(2, 10), { turns: 2 });
      const second = new Date(Date.parse(base.startTime) + 2 * WEEK);
      await book(second.toISOString());

      const res = await repeat(base.id).expect(201);
      const week = (n: number) =>
        new Date(Date.parse(base.startTime) + n * WEEK).toISOString();
      expect(res.body.data).toEqual({
        booked: [week(1), week(3), week(4)],
        skipped: [week(2)],
      });
      const rows = await db.query(
        `SELECT total_cents, by_business, customer_phone, end_time - start_time AS long FROM bookings WHERE series_id = (SELECT series_id FROM bookings WHERE id = $1)`,
        [base.id],
      );
      expect(rows).toHaveLength(4);
      expect(new Set(rows.map((r: any) => r.customer_phone)).size).toBe(1);
      expect(
        rows.every(
          (r: any) => r.total_cents === 2 * PRICE && r.long.hours === 2,
        ),
      ).toBe(true);
    });

    it('never doubles the bookings with two taps, and can be made longer', async () => {
      await startTrial();
      const { id } = await book(at(2, 10));
      await Promise.all([repeat(id), repeat(id)]);
      const count = async () =>
        Number(
          (
            await db.query(
              `SELECT count(*) FROM bookings WHERE business_id = $1 AND status = 'confirmed'`,
              [businessId],
            )
          )[0].count,
        );
      expect(await count()).toBe(5);
      const longer = await repeat(id, 8).expect(201);
      expect(longer.body.data.booked).toHaveLength(4);
      expect(longer.body.data.skipped).toHaveLength(0);
      await repeat(id, 8).expect(409);
      expect(await count()).toBe(9);
    });

    it('is not a fixed hour if no week could be booked', async () => {
      await startTrial();
      const { id } = await book(at(2, 10));
      await db.query(`UPDATE businesses SET opening_hours = $2 WHERE id = $1`, [
        businessId,
        JSON.stringify(Array(7).fill(null)),
      ]);
      await repeat(id).expect(409);
      const [row] = await db.query(
        `SELECT series_id FROM bookings WHERE id = $1`,
        [id],
      );
      expect(row.series_id).toBeNull();
    });

    it('counts weeks from today when the first one already passed', async () => {
      await startTrial();
      const { id } = await book(at(2, 10));
      const start = new Date(Date.parse(at(-10, 10)));
      await setPast(id, start);
      const res = await repeat(id).expect(201);
      expect(res.body.data.booked[0]).toBe(
        new Date(+start + 2 * WEEK).toISOString(),
      );
      expect(res.body.data.booked).toHaveLength(4);
    });

    it('cancels from one week on, also after Premium ends', async () => {
      await startTrial();
      const base = await book(at(2, 10));
      await repeat(base.id).expect(201);
      const [, , third] = await db.query(
        `SELECT id FROM bookings WHERE business_id = $1 ORDER BY start_time`,
        [businessId],
      );
      await db.query(`UPDATE premium_grants SET ends_at = now()`);
      const other = await registerOwner(app);
      await http(
        'post',
        `/bookings/${third.id}/cancel-following`,
        other.token,
      ).expect(403);
      const res = await http('post', `/bookings/${third.id}/cancel-following`);
      expect(res.body.data).toEqual({ cancelled: 3 });
      const left = await db.query(
        `SELECT id FROM bookings WHERE business_id = $1 AND status = 'confirmed'`,
        [businessId],
      );
      expect(left).toHaveLength(2);
      const single = await book(at(3, 15));
      await http('post', `/bookings/${single.id}/cancel-following`).expect(400);
    });

    it('works with a barber, and for someone invited', async () => {
      businessId = await createActiveBusiness(app, owner.token, {
        vertical: 'barbershop',
        services: [
          { name: 'Corte', durationMinutes: 30, priceCents: 2_500_000 },
        ],
        staff: [{ name: 'Kevin' }],
      });
      [{ id: serviceId }] = await servicesOf(businessId);
      const [barber] = (
        await http('get', `/staff/business/${businessId}`).expect(200)
      ).body.data;
      expect(barber).not.toHaveProperty('sharePercentage');
      await startTrial();
      const staff = await inviteStaff();
      const { id } = await book(at(2, 10), { staffMemberId: barber.id });
      const res = await repeat(id, 8, staff).expect(201);
      expect(res.body.data.booked).toHaveLength(8);
    });
  });

  describe('customers who stopped coming', () => {
    it('lists only those who came twice and have nothing booked', async () => {
      await http('get', `/bookings/business/${businessId}/lapsed`).expect(403);
      await startTrial();
      const visit = async (
        customer: ReturnType<typeof newCustomer>,
        daysAgo: number,
        noShow = false,
      ) => {
        const { id } = await book(at(3, 10), customer);
        await setPast(id, new Date(Date.now() - daysAgo * DAY));
        if (noShow) {
          await db.query(
            `UPDATE bookings SET no_show_at = now() WHERE id = $1`,
            [id],
          );
        }
      };
      const lost = newCustomer({ customerName: 'Se fue' });
      await visit(lost, 60);
      await visit(lost, 40);
      const recent = newCustomer({ customerName: 'Vino hace poco' });
      await visit(recent, 45);
      await visit(recent, 5);
      const once = newCustomer({ customerName: 'Vino una vez' });
      await visit(once, 50);
      const missed = newCustomer({ customerName: 'Faltó' });
      await visit(missed, 52);
      await visit(missed, 41, true);
      const coming = newCustomer({ customerName: 'Ya apartó' });
      await visit(coming, 70);
      await visit(coming, 55);
      await book(at(4, 10), coming);

      const res = await http('get', `/bookings/business/${businessId}/lapsed`);
      expect(res.body.data).toEqual([
        expect.objectContaining({
          fullName: 'Se fue',
          phone: lost.customerPhone,
          visits: 2,
        }),
      ]);
    });
  });

  describe('month report', () => {
    const thisMonth = () => bogotaDay(new Date().toISOString()).slice(0, 7);
    const report = (month = thisMonth(), token?: string) =>
      http('get', `/accounts/${businessId}/report?month=${month}`, token);

    it('is for owners with Premium and a real month', async () => {
      await report().expect(403);
      await startTrial();
      await report('2026-13').expect(400);
      await report().expect(200);
      const staff = await inviteStaff();
      await report(thisMonth(), staff).expect(403);
    });

    it('adds the month and compares it with the one before', async () => {
      await startTrial();
      const { id } = await book(at(2, 10));
      await http('post', `/payments/booking/${id}/collect`)
        .send({ provider: 'cash' })
        .expect(201);
      await http('post', `/accounts/${businessId}/expenses`)
        .send({ amountCents: 1_000_000, category: 'rent' })
        .expect(201);
      const { id: old } = await book(at(2, 12));
      await http('post', `/payments/booking/${old}/collect`)
        .send({ provider: 'cash' })
        .expect(201);
      const start = Date.parse(`${thisMonth()}-01T00:00:00-05:00`);
      const lastMonth = addMonths(new Date(start), -1);
      await db.query(`UPDATE payments SET paid_at = $2 WHERE booking_id = $1`, [
        old,
        lastMonth.toISOString(),
      ]);

      const { data } = (await report().expect(200)).body;
      expect(data).toMatchObject({
        inCents: PRICE,
        outCents: 1_000_000,
        previous: { inCents: PRICE, outCents: 0, isPartial: true },
        isByStaff: false,
      });
      expect(data.movements).toHaveLength(2);
      const before = await report(
        bogotaDay(lastMonth.toISOString()).slice(0, 7),
      );
      expect(before.body.data).toMatchObject({
        inCents: PRICE,
        previous: { inCents: 0, isPartial: false },
      });
    });

    it('says what each barber earned, without no-shows', async () => {
      businessId = await createActiveBusiness(app, owner.token, {
        vertical: 'barbershop',
        services: [
          { name: 'Corte', durationMinutes: 30, priceCents: 2_500_000 },
        ],
        staff: [{ name: 'Kevin' }],
      });
      [{ id: serviceId }] = await servicesOf(businessId);
      const [barber] = (await http('get', `/staff/business/${businessId}`)).body
        .data;
      const share = (percentage: number | null, token?: string) =>
        http('patch', `/accounts/staff/${barber.id}/share`, token).send({
          percentage,
        });
      await share(50).expect(403);
      await startTrial();

      const month = '2026-10';
      for (const [day, noShow] of [
        ['05', false],
        ['06', false],
        ['07', true],
      ] as const) {
        const { id } = await book(at(2, 10), { staffMemberId: barber.id });
        await setPast(id, new Date(`${month}-${day}T10:00:00-05:00`));
        if (noShow) {
          await db.query(
            `UPDATE bookings SET no_show_at = now() WHERE id = $1`,
            [id],
          );
        }
      }
      const placeOf = async () =>
        (await report(month).expect(200)).body.data.places[0];
      expect(await placeOf()).toMatchObject({
        name: 'Kevin',
        bookings: 2,
        soldCents: 5_000_000,
        sharePercentage: null,
        shareCents: null,
      });
      await share(45).expect(200);
      expect(await placeOf()).toMatchObject({
        sharePercentage: 45,
        shareCents: 2_250_000,
      });
      await share(101).expect(400);
      const other = await registerOwner(app);
      await share(10, other.token).expect(403);

      // Editar al barbero no borra su porcentaje.
      await http('patch', `/staff/${barber.id}`)
        .send({ name: 'Kevin R.' })
        .expect(200);
      expect(await placeOf()).toMatchObject({ sharePercentage: 45 });
    });
  });
});
