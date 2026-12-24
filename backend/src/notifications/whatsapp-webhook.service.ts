import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, timingSafeEqual } from 'crypto';
import { In, MoreThan, Repository } from 'typeorm';
import { bookingLink } from '../bookings/booking-link';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { DEFAULT_APP_URL } from '../common/constants';
import {
  Notification,
  NotificationStatus,
} from './entities/notification.entity';
import { WhatsAppService } from './whatsapp.service';

/** Una respuesta automática por celular cada hora: suficiente para una persona, y no sigue a otro robot. */
const REPLY_EVERY_MS = 60 * 60 * 1000;
/** Meta reintenta hasta 7 días: contestar un mensaje viejo solo confunde. */
const STALE_MS = 15 * 60 * 1000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Lo que no espera respuesta. */
const SILENT_TYPES = ['reaction', 'system', 'unsupported'];

interface WhatsAppStatus {
  status?: string;
  biz_opaque_callback_data?: string;
  errors?: { code?: number; title?: string }[];
}

interface WhatsAppMessage {
  from?: string;
  timestamp?: string;
  type?: string;
}

export interface WhatsAppEvent {
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string };
        statuses?: WhatsAppStatus[];
        messages?: WhatsAppMessage[];
      };
    }[];
  }[];
}

/** Lo que Meta le cuenta a Reservanza: avisos que no se entregaron y personas que contestan. */
@Injectable()
export class WhatsAppWebhookService {
  private readonly logger = new Logger(WhatsAppWebhookService.name);
  private readonly repliedAt = new Map<string, number>();

  constructor(
    private readonly config: ConfigService,
    private readonly whatsApp: WhatsAppService,
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
  ) {}

  isVerifyToken(token: unknown): boolean {
    const expected = this.config.get<string>('WHATSAPP_VERIFY_TOKEN');
    return !!expected && typeof token === 'string' && same(expected, token);
  }

  isSigned(rawBody: Buffer | undefined, signature: string | undefined) {
    const secret = this.config.get<string>('WHATSAPP_APP_SECRET');
    if (!secret || !rawBody || !signature) return false;
    const hash = createHmac('sha256', secret).update(rawBody).digest('hex');
    return same(`sha256=${hash}`, signature);
  }

  async handle(event: WhatsAppEvent): Promise<void> {
    const values = (event.entry ?? [])
      .flatMap(({ changes }) => changes ?? [])
      .flatMap(({ value }) => value ?? [])
      .filter(({ metadata }) =>
        this.whatsApp.isOwnNumber(metadata?.phone_number_id),
      );
    for (const { statuses, messages } of values) {
      for (const status of statuses ?? []) await this.saveFailure(status);
      for (const message of messages ?? []) await this.answer(message);
    }
  }

  /** Meta acepta el mensaje y después avisa si no llegó, por ejemplo si no tiene WhatsApp. */
  private async saveFailure({
    status,
    errors,
    biz_opaque_callback_data: id,
  }: WhatsAppStatus): Promise<void> {
    if (status !== 'failed') return;
    const [error] = errors ?? [];
    this.logger.warn(
      `WhatsApp no entregó ${id ?? 'un mensaje'}: ${error?.code} ${error?.title}`,
    );
    if (!id || !UUID.test(id)) return;
    await this.notificationsRepository.update(
      { id },
      { status: NotificationStatus.FAILED_PERMANENT, nextRetryAt: null },
    );
  }

  /** Nadie lee este número: se dice, y se lleva a la persona a su reserva. */
  private async answer(message: WhatsAppMessage): Promise<void> {
    const now = Date.now();
    if (!message.from || SILENT_TYPES.includes(message.type ?? '')) return;
    if (now - Number(message.timestamp) * 1000 > STALE_MS) return;
    const phone = `+${message.from}`;
    if (!this.whatsApp.canWriteTo(phone)) return;

    for (const [key, at] of this.repliedAt) {
      if (now - at > REPLY_EVERY_MS) this.repliedAt.delete(key);
    }
    if (this.repliedAt.has(phone)) return;
    this.repliedAt.set(phone, now);
    try {
      await this.whatsApp.reply(phone, await this.replyFor(phone));
    } catch (error) {
      // Sin error para Meta: si no, repite el mismo mensaje durante días.
      this.repliedAt.delete(phone);
      this.logger.warn(`No salió la respuesta: ${(error as Error).message}`);
    }
  }

  private async replyFor(phone: string): Promise<string> {
    const appUrl = this.config.get<string>('APP_URL') || DEFAULT_APP_URL;
    const intro =
      'Este número solo envía avisos de Reservanza y nadie lee las respuestas.';
    const booking = await this.bookingsRepository.findOne({
      where: {
        customerPhone: phone,
        byBusiness: false,
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        endTime: MoreThan(new Date()),
      },
      relations: { business: true },
      order: { startTime: 'ASC' },
    });
    if (!booking) return `${intro}\n\nTus reservas y tu agenda: ${appUrl}`;

    const secret = this.config.getOrThrow<string>('JWT_SECRET');
    const { name, phone: businessPhone } = booking.business;
    return [
      intro,
      `Para ver, cambiar o cancelar tu reserva en ${name}: ${appUrl}/r/${bookingLink(booking, secret)}`,
      businessPhone &&
        `Para hablar con ${name}: https://wa.me/${businessPhone.replace(/\D/g, '')}`,
    ]
      .filter(Boolean)
      .join('\n\n');
  }
}

const same = (expected: string, received: string): boolean => {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
};
