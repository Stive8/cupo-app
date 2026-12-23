import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createHmac, randomUUID } from 'crypto';
import request from 'supertest';
import { Repository } from 'typeorm';
import {
  Notification,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
} from '../src/notifications/entities/notification.entity';
import { NotificationsService } from '../src/notifications/notifications.service';
import { createTestApp } from './utils/test-app';
import {
  createActiveBusiness,
  createBooking,
  createService,
  newCustomer,
  registerOwner,
  turnIn,
} from './utils/fixtures';

const PATH = '/notifications/whatsapp';
const NUMBER_ID = '111';
const ENV = {
  WHATSAPP_TOKEN: 'clave',
  WHATSAPP_PHONE_NUMBER_ID: NUMBER_ID,
  WHATSAPP_APP_SECRET: 'secreto',
  WHATSAPP_VERIFY_TOKEN: 'verificar',
};

describe('WhatsApp (e2e)', () => {
  let app: INestApplication;
  let notifications: Repository<Notification>;
  let fetchMock: jest.SpyInstance;
  let owner: Awaited<ReturnType<typeof registerOwner>>;
  let businessId: string;
  let serviceId: string;

  beforeAll(async () => {
    Object.assign(process.env, ENV);
    app = await createTestApp();
    notifications = app.get(getRepositoryToken(Notification));
    owner = await registerOwner(app);
    businessId = await createActiveBusiness(app, owner.token);
    serviceId = await createService(app, owner.token, businessId);
  });
  afterAll(async () => {
    for (const key of Object.keys(ENV)) delete process.env[key];
    await app.close();
  });
  beforeEach(() => {
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementation(() => Promise.resolve(Response.json({})));
  });
  afterEach(() => fetchMock.mockRestore());

  const sent = () =>
    fetchMock.mock.calls.map(
      ([, init]) =>
        JSON.parse((init as RequestInit).body as string) as {
          to: string;
          type: string;
          text?: { body: string };
          template?: {
            name: string;
            components: { parameters: { text: string }[] }[];
          };
          biz_opaque_callback_data?: string;
        },
    );
  const receive = (value: object, secret = ENV.WHATSAPP_APP_SECRET) => {
    const body = JSON.stringify({
      entry: [
        {
          changes: [
            { value: { metadata: { phone_number_id: NUMBER_ID }, ...value } },
          ],
        },
      ],
    });
    const hash = createHmac('sha256', secret).update(body).digest('hex');
    return request(app.getHttpServer())
      .post(PATH)
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', `sha256=${hash}`)
      .send(body);
  };
  const message = (from: string, extra: object = {}) => ({
    messages: [
      {
        from: from.replace('+', ''),
        timestamp: String(Math.floor(Date.now() / 1000)),
        type: 'text',
        ...extra,
      },
    ],
  });
  const verify = (token: string) =>
    request(app.getHttpServer()).get(PATH).query({
      'hub.mode': 'subscribe',
      'hub.verify_token': token,
      'hub.challenge': '12345',
    });

  it('answers the challenge of Meta as it came', async () => {
    const res = await verify('verificar').expect(200);
    expect(res.text).toBe('12345');
    await verify('otro').expect(403);
  });

  it('rejects what Meta did not sign', async () => {
    await receive(message('+573001112233'), 'otro').expect(401);
    await request(app.getHttpServer()).post(PATH).send({}).expect(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('takes whoever answers to their booking, once', async () => {
    const customer = newCustomer();
    const booking = await createBooking(app, customer, serviceId, turnIn(80));
    await receive(message(customer.customerPhone)).expect(200);
    await receive(message(customer.customerPhone)).expect(200);
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toMatchObject({
      to: customer.customerPhone,
      type: 'text',
    });
    expect(sent()[0].text?.body).toContain(`/r/${booking.link}`);
  });

  it('stays quiet with old messages, reactions and other numbers', async () => {
    const old = String(Math.floor(Date.now() / 1000) - 3600);
    await receive(message('+573001110001', { timestamp: old })).expect(200);
    await receive(message('+573001110002', { type: 'reaction' })).expect(200);
    await receive({
      metadata: { phone_number_id: '999' },
      ...message('+573001110003'),
    }).expect(200);
    await receive({}).expect(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not make Meta repeat a message when the answer fails', async () => {
    fetchMock.mockRejectedValue(new Error('sin red'));
    await receive(message('+573001110004')).expect(200);
  });

  it('sends the approved template and notes when it was not delivered', async () => {
    const customer = newCustomer();
    const booking = await createBooking(app, customer, serviceId, turnIn(100));
    // Primera en la fila: otras pruebas dejan mensajes.
    const notice = await notifications.save(
      notifications.create({
        userId: null,
        bookingId: booking.id,
        channel: NotificationChannel.WHATSAPP,
        type: NotificationType.CONFIRMATION,
        status: NotificationStatus.PENDING,
        scheduledAt: new Date('2020-01-01T00:00:00Z'),
      }),
    );
    await app.get(NotificationsService).dispatchPending();
    const mine = sent().find((m) => m.biz_opaque_callback_data === notice.id);
    expect(mine?.to).toBe(customer.customerPhone);
    expect(mine?.template?.name).toBe('cupo_reserva_confirmada');
    expect(mine?.template?.components[0].parameters[3].text).toContain(
      `/r/${booking.link}`,
    );
    const status = async () =>
      (await notifications.findOneByOrFail({ id: notice.id })).status;
    expect(await status()).toBe(NotificationStatus.SENT);

    const report = (state: string, id: string) =>
      receive({
        statuses: [
          {
            status: state,
            biz_opaque_callback_data: id,
            errors: [{ code: 131026, title: 'Message undeliverable' }],
          },
        ],
      }).expect(200);
    await report('delivered', notice.id);
    expect(await status()).toBe(NotificationStatus.SENT);
    await report('failed', 'no-es-un-id');
    await report('failed', randomUUID());
    await report('failed', notice.id);
    expect(await status()).toBe(NotificationStatus.FAILED_PERMANENT);
  });

  it('keeps showing the code on screen while Meta does not allow codes', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/phone/code')
      .send({ phone: newCustomer().customerPhone })
      .expect(200);
    expect(res.body.data.testCode).toMatch(/^\d{6}$/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
