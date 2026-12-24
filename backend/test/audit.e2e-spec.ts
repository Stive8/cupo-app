import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/test-app';
import {
  at,
  createActiveBusiness,
  createBooking,
  createService,
  newCustomer,
  registerOwner,
  simulatePayment,
  TestBooking,
  TestUser,
  turnIn,
} from './utils/fixtures';
import { buildWompiEvent } from './utils/wompi';

/** Lo que encontró la auditoría de reservas, dinero y errores. */
describe('Audit (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let owner: TestUser;
  let businessId: string;
  let serviceId: string;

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
    serviceId = await createService(app, owner.token, businessId);
  });

  const api = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const book = (startTime: string, turns?: number) =>
    createBooking(app, newCustomer(), serviceId, startTime, turns);
  const paid = async (startTime: string, turns?: number) => {
    const booking = await book(startTime, turns);
    await simulatePayment(app, booking);
    return booking;
  };
  const view = async ({ link }: { link: string }) =>
    (await api('get', `/bookings/link/${link}`).expect(200)).body.data;
  const cancel = (
    { link }: { link: string },
    refundCents: number,
    keptCents: number,
  ) =>
    api('post', `/bookings/link/${link}/cancel`).send({
      refundCents,
      keptCents,
    });
  const collect = ({ id }: TestBooking) =>
    api('post', `/payments/booking/${id}/collect`, owner.token).send({
      provider: 'cash',
    });
  const age = (id: string) =>
    db.query(
      `UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1`,
      [id],
    );
  const notificationsOf = (id: string): Promise<{ type: string }[]> =>
    db.query(
      `SELECT type, user_id FROM notifications WHERE booking_id = $1 AND type = 'cancellation'`,
      [id],
    );

  describe('many people at once', () => {
    // Cada operación pedía una segunda conexión: con diez a la vez, nadie terminaba.
    it('does not hang with 30 simultaneous payments, moves and cancellations', async () => {
      const bookings: TestBooking[] = [];
      for (let i = 0; i < 30; i++) bookings.push(await book(turnIn(48 + i)));

      const statuses = async (calls: request.Test[]) => [
        ...new Set((await Promise.all(calls)).map(({ status }) => status)),
      ];
      expect(
        await statuses(
          bookings.map(({ link }) =>
            api('post', `/payments/link/${link}/simulate`).send({
              outcome: 'approved',
            }),
          ),
        ),
      ).toEqual([201]);
      expect(
        await statuses(
          bookings.map(({ id }, i) =>
            api('post', `/bookings/${id}/reschedule`, owner.token).send({
              serviceId,
              startTime: turnIn(100 + i),
            }),
          ),
        ),
      ).toEqual([201]);
      expect(await statuses(bookings.map(collect))).toEqual([201]);
      expect(
        await statuses(
          bookings.map((booking) => cancel(booking, booking.totalCents, 0)),
        ),
      ).toEqual([201]);
    });

    it('keeps bookings and money consistent under random simultaneous actions', async () => {
      const second = await createService(app, owner.token, businessId);
      const services = [serviceId, second];
      const pick = <T>(list: T[]) =>
        list[Math.floor(Math.random() * list.length)];
      // Pocas horas para mucha gente, a lado y lado del límite de 24 horas.
      const hours = [3, 4, 5, 30, 31, 32].map((h) => turnIn(h));
      const known: TestBooking[] = [];
      const seen = new Set<number>();

      const step = async () => {
        const known1 = known.length ? pick(known) : null;
        const action = known1 ? Math.floor(Math.random() * 9) : 0;
        let res: request.Response;
        if (action <= 2 || !known1) {
          res = await api('post', '/bookings').send({
            ...newCustomer(),
            serviceIds: Math.random() < 0.5 ? services : [pick(services)],
            startTime: pick(hours),
            turns: pick([1, 1, 2]),
          });
          if (res.status === 201) known.push(res.body.data);
        } else if (action <= 4) {
          res = await api(
            'post',
            `/payments/link/${known1.link}/simulate`,
          ).send({ outcome: Math.random() < 0.8 ? 'approved' : 'rejected' });
        } else if (action === 5) {
          const { cancelRefundCents, cancelKeptCents } = await view(known1);
          res = await cancel(known1, cancelRefundCents, cancelKeptCents);
        } else if (action === 6) {
          res = await collect(known1);
        } else if (action === 7) {
          res = await api(
            'post',
            `/bookings/${known1.id}/reschedule`,
            owner.token,
          ).send({ serviceId: pick(services), startTime: pick(hours) });
        } else {
          res = await api(
            'post',
            `/bookings/${known1.id}/cancel-by-business`,
            owner.token,
          );
        }
        seen.add(res.status);
      };
      await Promise.all(
        Array.from({ length: 12 }, async () => {
          for (let i = 0; i < 25; i++) await step();
        }),
      );

      // Solo aciertos y rechazos con explicación, nunca una falla del servidor.
      expect(
        [...seen].filter((s) => ![200, 201, 400, 409].includes(s)),
      ).toEqual([]);
      const [{ crossed }] = await db.query(
        `SELECT count(*)::int AS crossed FROM bookings a JOIN bookings b
           ON a.id < b.id AND a.service_id = b.service_id
           AND a.start_time < b.end_time AND a.end_time > b.start_time
         WHERE a.business_id = $1 AND a.status IN ('pending','confirmed') AND b.status IN ('pending','confirmed')`,
        [businessId],
      );
      expect(crossed).toBe(0);
      const wrong = await db.query(
        `SELECT b.id, b.status, b.cancellation_reason, array_agg(p.status || ':' || p.provider) AS payments
         FROM bookings b JOIN payments p ON p.booking_id = b.id AND p.deleted_at IS NULL
         WHERE b.business_id = $1 GROUP BY b.id
         HAVING (b.status = 'confirmed' AND bool_or(p.status IN ('refund_pending', 'refunded')))
           OR (b.status = 'confirmed' AND NOT bool_or(p.status = 'approved' AND p.provider = 'wompi'))
           OR (b.status = 'cancelled' AND bool_or(p.status = 'approved' AND p.provider <> 'wompi'))
           OR (b.status = 'cancelled' AND b.cancellation_reason <> 'customer' AND bool_or(p.status = 'approved'))`,
        [businessId],
      );
      expect(wrong).toEqual([]);
    });
  });

  describe('money when cancelling', () => {
    it('with less than 24 h only the deposit is lost, not what was paid at the venue', async () => {
      const booking = await paid(turnIn(5));
      await collect(booking).expect(201);
      const rest = booking.totalCents - booking.depositCents;
      expect(await view(booking)).toMatchObject({
        cancelRefundCents: rest,
        cancelKeptCents: booking.depositCents,
      });
      await cancel(booking, rest, booking.depositCents).expect(201);
      expect(await view(booking)).toMatchObject({
        status: 'cancelled',
        paidCents: booking.depositCents,
        refundCents: rest,
      });
    });

    it('never loses a deposit the screen had not mentioned', async () => {
      const booking = await book(turnIn(5));
      // La pantalla decía "no has pagado nada" y el pago entró mientras tanto.
      await simulatePayment(app, booking);
      await cancel(booking, 0, 0).expect(409);
      expect((await view(booking)).status).toBe('confirmed');
    });

    it('does not ask to return a collection deleted by mistake', async () => {
      const booking = await paid(turnIn(60));
      const { body } = await collect(booking).expect(201);
      await api('delete', `/payments/${body.data.id}`, owner.token).expect(200);
      await cancel(booking, booking.depositCents, 0).expect(201);
      const rows = await db.query(`SELECT status FROM payments WHERE id = $1`, [
        body.data.id,
      ]);
      expect(rows).toEqual([{ status: 'approved' }]);
    });

    it('shows what was overpaid after moving to a cheaper hour', async () => {
      const booking = await paid(at(3, 10), 3);
      await api('patch', `/services/${serviceId}`, owner.token)
        .send({ priceCents: 100_000 })
        .expect(200);
      await api('post', `/bookings/${booking.id}/reschedule`, owner.token)
        .send({ serviceId, startTime: at(4, 10) })
        .expect(201);
      expect(await view(booking)).toMatchObject({
        totalCents: 300_000,
        balanceCents: 0,
        creditCents: booking.depositCents - 300_000,
      });
    });

    it('does not let a business disappear while it owes a refund', async () => {
      const booking = await paid(turnIn(60));
      await cancel(booking, booking.depositCents, 0).expect(201);
      const res = await api(
        'delete',
        `/businesses/${businessId}`,
        owner.token,
      ).expect(409);
      expect(res.body.message).toContain('devoluciones pendientes');
      await api(
        'post',
        `/payments/booking/${booking.id}/refunded`,
        owner.token,
      ).expect(201);
      await api('delete', `/businesses/${businessId}`, owner.token).expect(200);
    });
  });

  describe('late payments', () => {
    const payLate = async (booking: TestBooking, reference: string) =>
      api('post', '/payments/webhook')
        .send(
          buildWompiEvent({
            reference,
            status: 'APPROVED',
            amountCents: booking.depositCents,
            transactionId: `late-${reference}`,
          }),
        )
        .expect(200);
    const expired = async () => {
      const booking = await book(turnIn(60));
      const { body } = await api(
        'post',
        `/payments/link/${booking.link}`,
      ).expect(201);
      await age(booking.id);
      return { booking, reference: body.data.reference as string };
    };

    it('stops asking for the payment as soon as the hold ends', async () => {
      const { booking } = await expired();
      expect(await view(booking)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'expired',
        canCancel: false,
      });
    });

    it('does not revive a booking of a closed business', async () => {
      const { booking, reference } = await expired();
      await view(booking);
      await api('delete', `/businesses/${businessId}`, owner.token).expect(200);
      await payLate(booking, reference);
      expect(await view(booking)).toMatchObject({
        status: 'cancelled',
        refundCents: booking.depositCents,
      });
    });

    it('tells both sides when the money must go back', async () => {
      const { booking, reference } = await expired();
      await view(booking);
      const [{ start_time }] = await db.query(
        `SELECT start_time FROM bookings WHERE id = $1`,
        [booking.id],
      );
      await book(start_time.toISOString());
      await payLate(booking, reference);
      // Una a quien reservó y dos al dueño: WhatsApp y correo.
      expect(await notificationsOf(booking.id)).toHaveLength(3);
    });
  });

  describe('what the customer was shown', () => {
    it('does not book at another price without saying so', async () => {
      const send = (totalCents: number) =>
        api('post', '/bookings').send({
          ...newCustomer(),
          serviceIds: [serviceId],
          startTime: turnIn(60),
          totalCents,
        });
      await api('patch', `/services/${serviceId}`, owner.token)
        .send({ priceCents: 9_000_000 })
        .expect(200);
      const res = await send(5_000_000).expect(409);
      expect(res.body.message).toContain('ahora vale $90.000');
      await send(9_000_000).expect(201);
    });

    it('does not offer hours beyond the 90 days that can be booked', async () => {
      const day = new Date(Date.now() + 95 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const res = await api(
        'get',
        `/agenda/${businessId}/free?from=${day}&days=1`,
      ).expect(200);
      expect(
        res.body.data.flatMap((each: { turns: unknown[] }) => each.turns),
      ).toEqual([]);
    });

    it('shows the phone of the business to whoever booked', async () => {
      await api('patch', `/businesses/${businessId}`, owner.token)
        .send({ phone: '310 555 1234' })
        .expect(200);
      const booking = await paid(turnIn(60));
      expect((await view(booking)).businessPhone).toBe('+573105551234');
    });

    it('says whether WhatsApp messages really go out', async () => {
      const res = await api('get', '/notifications/channels').expect(200);
      expect(res.body.data).toEqual({
        whatsapp: false,
        email: false,
        codes: 'whatsapp',
      });
    });
  });

  describe('error messages', () => {
    const ENGLISH =
      /\b(must|should|not|is|the|error|unauthorized|forbidden|cannot|invalid|unexpected|failed|server)\b/i;

    it('are always in Spanish and never a 500', async () => {
      const bad = newCustomer();
      const valid = { ...bad, serviceIds: [serviceId], startTime: turnIn(60) };
      const send = (path: string, body: object, token?: string) =>
        api('post', path, token).send(body);
      const cases: [string, request.Test, number][] = [
        ['vacío', send('/bookings', {}), 400],
        ['dato de más', send('/bookings', { ...valid, x: 1 }), 400],
        ['turnos', send('/bookings', { ...valid, turns: 1.5 }), 400],
        ['nulo', send('/bookings', { ...valid, customerName: 'a\0b' }), 400],
        [
          '31 de febrero',
          send('/bookings', { ...valid, startTime: '2027-02-31T10:00:00Z' }),
          400,
        ],
        [
          'JSON roto',
          api('post', '/bookings')
            .set('Content-Type', 'application/json')
            .send('{"a":'),
          400,
        ],
        ['pesado', send('/bookings', { notes: 'a'.repeat(200_000) }), 413],
        ['id', api('get', '/businesses/abc'), 400],
        ['ruta', api('get', '/nada'), 404],
        ['sin sesión', api('get', '/bookings/me'), 401],
        ['sin permiso', api('get', '/bookings/me', owner.token), 403],
        ['enlace', api('get', '/bookings/link/%00%FF'), 400],
        ['negocio', send('/businesses', { services: [{}] }, owner.token), 400],
      ];
      for (const [name, call, status] of cases) {
        const res = await call;
        const text = [res.body.message].flat().join('. ');
        expect({ name, status: res.status }).toEqual({ name, status });
        expect({ name, text }).toEqual({
          name,
          text: expect.not.stringMatching(ENGLISH) as string,
        });
        expect(res.body.success).toBe(false);
      }
    });

    it('do not repeat the position of the court', async () => {
      const res = await api('post', '/businesses', owner.token)
        .send({
          name: 'Canchas',
          address: 'Calle 1',
          cityCode: '11001',
          openingHours: Array.from({ length: 7 }, () => ({
            open: 0,
            close: 1440,
          })),
          services: [
            { name: '', kind: 'padel', durationMinutes: 60, priceCents: 5 },
          ],
        })
        .expect(400);
      expect([...res.body.message].sort()).toEqual([
        'El precio mínimo es $1.000',
        'Ponle un nombre',
      ]);
    });
  });
});
