import { INestApplication } from '@nestjs/common';
import request from 'supertest';

export const TEST_PASSWORD = 'password123';

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}@test.cupo`;
}

export interface TestUser {
  token: string;
  userId: string;
  email: string;
}

/** Quien reserva: un nombre y un celular, sin cuenta. */
export interface TestCustomer {
  customerName: string;
  customerPhone: string;
}

let lastPhone = Math.floor(Math.random() * 900_000_000) + 3_000_000_000;

export const newCustomer = (
  overrides: Partial<TestCustomer> = {},
): TestCustomer => ({
  customerName: 'Cliente de prueba',
  customerPhone: `+57${++lastPhone}`,
  ...overrides,
});

/** Entra con el celular. Sin WhatsApp configurado, el código llega en la respuesta. */
export async function loginByPhone(
  app: INestApplication,
  phone: string,
): Promise<{ token: string; userId: string }> {
  const sent = await request(app.getHttpServer())
    .post('/auth/phone/code')
    .send({ phone })
    .expect(200);
  const res = await request(app.getHttpServer())
    .post('/auth/phone/verify')
    .send({ phone, code: sent.body.data.testCode })
    .expect(200);
  return { token: res.body.data.accessToken, userId: res.body.data.user.id };
}

export async function registerOwner(
  app: INestApplication,
  overrides: { email?: string; fullName?: string; phone?: string } = {},
): Promise<TestUser> {
  const email = overrides.email ?? uniqueEmail('owner');

  const registerRes = await request(app.getHttpServer())
    .post('/auth/register')
    .send({
      email,
      password: TEST_PASSWORD,
      fullName: overrides.fullName ?? 'Test User',
      role: 'business_owner',
      phone: overrides.phone,
    })
    .expect(201);

  return {
    token: registerRes.body.data.accessToken,
    userId: registerRes.body.data.user.id,
    email,
  };
}

const HOUR = 60 * 60 * 1000;

/** Abierto las 24 horas, para que cualquier hora en punto sea un turno. */
export const ALWAYS_OPEN = Array.from({ length: 7 }, () => ({
  open: 0,
  close: 1440,
}));

export const BOGOTA = '11001';

export interface NewBusiness {
  name?: string;
  cityCode?: string;
  depositPercentage?: number;
  openingHours?: ({ open: number; close: number } | null)[];
  nightStartsAt?: number;
  services?: object[];
  vertical?: string;
  staff?: object[];
}

export const businessBody = (overrides: NewBusiness = {}) => ({
  name: 'Cancha de prueba',
  address: 'Calle 1 # 2-3',
  cityCode: BOGOTA,
  openingHours: ALWAYS_OPEN,
  services: [
    {
      name: 'Cancha inicial',
      kind: 'football_5',
      durationMinutes: 60,
      priceCents: 5_000_000,
    },
  ],
  ...overrides,
});

export async function createActiveBusiness(
  app: INestApplication,
  ownerToken: string,
  overrides: NewBusiness = {},
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/businesses')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send(businessBody(overrides))
    .expect(201);

  return res.body.data.id;
}

/** Próxima hora en punto después de cierto número de horas. */
export const turnIn = (hours: number): string =>
  new Date((Math.ceil(Date.now() / HOUR) + hours) * HOUR).toISOString();

/** Día en Colombia como YYYY-MM-DD. */
export const bogotaDay = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

/** Dentro de unos días, a cierta hora de Colombia. */
export const at = (days: number, hour: number): string =>
  new Date(
    Date.parse(`${bogotaDay(turnIn(days * 24))}T00:00:00-05:00`) + hour * HOUR,
  ).toISOString();

export async function createService(
  app: INestApplication,
  ownerToken: string,
  businessId: string,
  overrides: {
    name?: string;
    priceCents?: number;
    durationMinutes?: number;
  } = {},
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/services')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      businessId,
      name: overrides.name ?? 'Cancha sintetica 1 hora',
      durationMinutes: overrides.durationMinutes ?? 60,
      priceCents: overrides.priceCents ?? 5_000_000,
    })
    .expect(201);

  return res.body.data.id;
}

export interface TestBooking {
  id: string;
  link: string;
  status: string;
  serviceId: string;
  depositCents: number;
  totalCents: number;
}

/** Paga el depósito con el modo simulado. */
export async function simulatePayment(
  app: INestApplication,
  { link }: Pick<TestBooking, 'link'>,
  outcome: 'approved' | 'rejected' = 'approved',
): Promise<void> {
  await request(app.getHttpServer())
    .post(`/payments/link/${link}/simulate`)
    .send({ outcome })
    .expect(201);
}

export async function createBooking(
  app: INestApplication,
  customer: TestCustomer,
  serviceId: string,
  startTime: string,
  turns?: number,
): Promise<TestBooking> {
  const res = await request(app.getHttpServer())
    .post('/bookings')
    .send({ ...customer, serviceIds: [serviceId], startTime, turns })
    .expect(201);

  return res.body.data;
}
