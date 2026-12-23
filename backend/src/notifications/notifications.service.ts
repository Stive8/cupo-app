import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  IsNull,
  LessThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import { Twilio } from 'twilio';
import { APP_TIME_ZONE, DEFAULT_APP_URL } from '../common/constants';
import { bookingLink } from '../bookings/booking-link';
import {
  Booking,
  BookingStatus,
  CancellationReason,
} from '../bookings/entities/booking.entity';
import { formatCents } from '../common/money';
import {
  Payment,
  PaymentProvider,
  PaymentStatus,
} from '../payments/entities/payment.entity';
import { User } from '../users/entities/user.entity';
import { EmailService } from './email.service';
import {
  Notification,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
} from './entities/notification.entity';

const REMINDER_24H_MS = 24 * 60 * 60 * 1000;
const REMINDER_1H_MS = 60 * 60 * 1000;
const DISPATCH_BATCH_SIZE = 50;

// Máximo 3 intentos de envío en total. RETRY_BACKOFF_MS[i] es la espera antes
// del intento (i+2)-ésimo, es decir el gap tras la i-ésima falla: 1 min antes
// del 2do intento, 5 min antes del 3ro. Al agotar el 3er intento se marca
// FAILED_PERMANENT y no se vuelve a programar.
const MAX_SEND_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = [60 * 1000, 5 * 60 * 1000];

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly twilioClient: Twilio | null;
  /** En la prueba gratis de Twilio solo se le puede escribir a estos celulares. */
  private readonly testPhones: string[];
  private dispatching = false;

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly emailService: EmailService,
  ) {
    const twilioSid = this.config.get<string>('TWILIO_ACCOUNT_SID');
    const twilioToken = this.config.get<string>('TWILIO_AUTH_TOKEN');
    this.twilioClient =
      twilioSid && twilioToken ? new Twilio(twilioSid, twilioToken) : null;
    this.testPhones = (this.config.get<string>('WHATSAPP_TEST_PHONES') ?? '')
      .split(',')
      .map((phone) => phone.trim())
      .filter(Boolean);
  }

  /** Avisa al cliente (con recordatorios) y al dueño del negocio. */
  async scheduleBookingConfirmed(
    booking: Booking,
    ownerId: string,
    manager: EntityManager,
  ): Promise<void> {
    await this.notifyCustomer(booking, NotificationType.CONFIRMATION, manager);
    await this.scheduleReminders(booking, manager);
    await this.notifyOwner(
      ownerId,
      booking,
      NotificationType.CONFIRMATION,
      manager,
    );
  }

  /** Recordatorios de 24 h y 1 h antes. */
  async scheduleReminders(
    booking: Booking,
    manager: EntityManager,
  ): Promise<void> {
    const now = new Date();
    const entries = [
      { type: NotificationType.REMINDER_24H, before: REMINDER_24H_MS },
      { type: NotificationType.REMINDER_1H, before: REMINDER_1H_MS },
    ]
      .map(({ type, before }) => ({
        type,
        scheduledAt: new Date(booking.startTime.getTime() - before),
      }))
      .filter((entry) => entry.scheduledAt > now);
    await this.createForCustomer(booking, entries, manager);
  }

  /** Cambia los recordatorios a la hora nueva y le avisa a quien reservó por la app. */
  async scheduleBookingRescheduled(
    booking: Booking,
    manager: EntityManager,
  ): Promise<void> {
    await this.cancelPending(booking.id, manager);
    if (!booking.byBusiness) {
      await this.notifyCustomer(booking, NotificationType.RESCHEDULED, manager);
    }
    await this.scheduleReminders(booking, manager);
  }

  notifyCustomer(
    booking: Booking,
    type: NotificationType,
    manager: EntityManager,
  ): Promise<void> {
    return this.createForCustomer(
      booking,
      [{ type, scheduledAt: new Date() }],
      manager,
    );
  }

  notifyOwner(
    ownerId: string,
    booking: Booking,
    type: NotificationType,
    manager: EntityManager,
  ): Promise<void> {
    return this.createForUser(
      ownerId,
      booking.id,
      [{ type, scheduledAt: new Date() }],
      manager,
    );
  }

  /**
   * Si a ese celular le llegan mensajes; sin celular, si le llegan a cualquiera.
   * Durante la prueba gratis no se le promete nada a quien no está en ella.
   */
  canSendWhatsApp(phone?: string): boolean {
    if (!this.twilioClient) return false;
    if (this.testPhones.length === 0) return true;
    return phone !== undefined && this.testPhones.includes(phone);
  }

  async sendWhatsApp(phone: string, body: string): Promise<void> {
    if (!this.twilioClient) {
      throw new Error(
        'Twilio no está configurado (TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN)',
      );
    }
    if (!this.canSendWhatsApp(phone)) {
      throw new Error('Ese celular no está en la prueba de WhatsApp');
    }
    await this.twilioClient.messages.create({
      from: `whatsapp:${this.config.get<string>('TWILIO_WHATSAPP_FROM')}`,
      to: `whatsapp:${phone}`,
      body,
    });
  }

  /** Anula los avisos que aún no salen, por ejemplo recordatorios de una reserva cancelada. */
  async cancelPending(
    bookingId: string,
    manager: EntityManager,
  ): Promise<void> {
    await manager.update(
      Notification,
      { bookingId, status: NotificationStatus.PENDING },
      { status: NotificationStatus.CANCELLED },
    );
    // Las fallidas en espera de reintento tampoco deben salir ya.
    await manager.update(
      Notification,
      {
        bookingId,
        status: NotificationStatus.FAILED,
        nextRetryAt: Not(IsNull()),
      },
      { status: NotificationStatus.CANCELLED, nextRetryAt: null },
    );
  }

  /** A quien reservó sin cuenta se le escribe solo por WhatsApp, si dejó el celular. */
  private async createForCustomer(
    booking: Booking,
    entries: { type: NotificationType; scheduledAt: Date }[],
    manager: EntityManager,
  ): Promise<void> {
    if (booking.userId) {
      await this.createForUser(booking.userId, booking.id, entries, manager);
    } else if (booking.customerPhone) {
      await manager.save(
        entries.map((entry) =>
          this.build(
            null,
            booking.id,
            NotificationChannel.WHATSAPP,
            entry,
            manager,
          ),
        ),
      );
    }
  }

  /** Por WhatsApp y por correo. */
  private async createForUser(
    userId: string,
    bookingId: string,
    entries: { type: NotificationType; scheduledAt: Date }[],
    manager: EntityManager,
  ): Promise<void> {
    const rows = entries.flatMap((entry) =>
      [NotificationChannel.WHATSAPP, NotificationChannel.EMAIL].map((channel) =>
        this.build(userId, bookingId, channel, entry, manager),
      ),
    );
    await manager.save(rows);
  }

  private build(
    userId: string | null,
    bookingId: string,
    channel: NotificationChannel,
    entry: { type: NotificationType; scheduledAt: Date },
    manager: EntityManager,
  ): Notification {
    return manager.create(Notification, {
      userId,
      bookingId,
      channel,
      type: entry.type,
      status: NotificationStatus.PENDING,
      scheduledAt: entry.scheduledAt,
      sentAt: null,
    });
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async dispatchPending(): Promise<void> {
    // Un lote lento no debe solaparse con el siguiente y enviar dos veces.
    if (this.dispatching) return;
    this.dispatching = true;
    try {
      const now = new Date();
      // OR de dos condiciones independientes: notificaciones nuevas (PENDING, ya
      // llegó su scheduledAt) y notificaciones en reintento (FAILED, ya llegó su
      // nextRetryAt). Al filtrar por tiempo dentro del WHERE, las que todavía están
      // esperando su ventana de retry no entran en el resultado y no ocupan cupo
      // del batch de 50.
      const pending = await this.notificationsRepository.find({
        where: [
          {
            status: NotificationStatus.PENDING,
            scheduledAt: LessThanOrEqual(now),
          },
          {
            status: NotificationStatus.FAILED,
            nextRetryAt: LessThanOrEqual(now),
          },
        ],
        order: { scheduledAt: 'ASC' },
        take: DISPATCH_BATCH_SIZE,
      });
      for (const notification of pending) {
        await this.send(notification);
      }
    } finally {
      this.dispatching = false;
    }
  }

  private async send(notification: Notification): Promise<void> {
    try {
      const [booking, recipient] = await Promise.all([
        this.bookingsRepository.findOne({
          where: { id: notification.bookingId },
          relations: {
            business: true,
            service: true,
            user: true,
            staffMember: true,
          },
          withDeleted: true,
        }),
        notification.userId
          ? this.usersRepository.findOne({ where: { id: notification.userId } })
          : null,
      ]);

      if (!booking || (notification.userId && !recipient)) {
        throw new Error('Booking o destinatario no encontrado');
      }

      const isReminder =
        notification.type === NotificationType.REMINDER_24H ||
        notification.type === NotificationType.REMINDER_1H;
      // Si el servidor estuvo apagado, un recordatorio puede salir tarde.
      const isUseless =
        booking.status !== BookingStatus.CONFIRMED ||
        booking.startTime <= new Date();
      if (isReminder && isUseless) {
        notification.status = NotificationStatus.CANCELLED;
        await this.notificationsRepository.save(notification);
        return;
      }

      const forOwner = recipient?.id === booking.business.ownerId;
      // Al dueño que no dejó su celular se le escribe al del negocio.
      const phone = recipient
        ? (recipient.phone ?? (forOwner ? booking.business.phone : null))
        : booking.customerPhone;
      const refundCents =
        (await this.bookingsRepository.manager.sum(Payment, 'amountCents', {
          bookingId: booking.id,
          status: PaymentStatus.REFUND_PENDING,
        })) ?? 0;
      const isDirect = await this.bookingsRepository.manager.exists(Payment, {
        where: { bookingId: booking.id, provider: PaymentProvider.DIRECT },
      });
      const message = this.buildMessage(
        notification.type,
        booking,
        forOwner,
        refundCents,
        isDirect,
      );

      if (notification.channel === NotificationChannel.WHATSAPP) {
        if (!phone) {
          throw new Error('El destinatario no tiene teléfono registrado');
        }
        await this.sendWhatsApp(phone, message);
      } else {
        if (!recipient?.email) {
          throw new Error('El destinatario no tiene correo');
        }
        await this.emailService.send({
          to: recipient.email,
          subject: this.buildSubject(notification.type, forOwner),
          text: message,
        });
      }

      notification.status = NotificationStatus.SENT;
      notification.sentAt = new Date();
      notification.nextRetryAt = null;
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar la notificación ${notification.id}: ${(error as Error).message}`,
      );
      notification.retryCount += 1;

      if (notification.retryCount >= MAX_SEND_ATTEMPTS) {
        notification.status = NotificationStatus.FAILED_PERMANENT;
        notification.nextRetryAt = null;
        this.logger.warn(
          `Notificación ${notification.id} agotó sus ${MAX_SEND_ATTEMPTS} intentos, requiere revisión manual`,
        );
      } else {
        notification.status = NotificationStatus.FAILED;
        const backoffMs = RETRY_BACKOFF_MS[notification.retryCount - 1];
        notification.nextRetryAt = new Date(Date.now() + backoffMs);
      }
    }

    await this.notificationsRepository.save(notification);
  }

  private buildSubject(type: NotificationType, forOwner: boolean): string {
    switch (type) {
      case NotificationType.CONFIRMATION:
        return forOwner
          ? 'Tienes una nueva reserva'
          : 'Tu reserva fue confirmada';
      case NotificationType.REMINDER_24H:
      case NotificationType.REMINDER_1H:
        return 'Recordatorio de tu reserva';
      case NotificationType.CANCELLATION:
        return 'Una reserva fue cancelada';
      case NotificationType.RESCHEDULED:
        return forOwner
          ? 'Una reserva cambió de hora'
          : 'Tu reserva cambió de hora';
      case NotificationType.PAYMENT_REPORTED:
        return 'Reservaron: revisa si te llega el anticipo';
    }
  }

  private buildMessage(
    type: NotificationType,
    booking: Booking,
    forOwner: boolean,
    refundCents: number,
    isDirect: boolean,
  ): string {
    const businessName = booking.business.name;
    const serviceName = booking.staffMember
      ? `${booking.service.name} con ${booking.staffMember.name}`
      : booking.service.name;
    const startTime = booking.startTime.toLocaleString('es-CO', {
      timeZone: APP_TIME_ZONE,
      dateStyle: 'full',
      timeStyle: 'short',
    });
    const contact = [
      booking.user?.fullName ?? booking.customerName,
      booking.user?.phone ?? booking.customerPhone,
    ]
      .filter(Boolean)
      .join(', ');
    // Lo que apartó el negocio a mano se arregla con el negocio, no con un enlace.
    const link = booking.byBusiness
      ? ''
      : ` Para verla, cambiarla o cancelarla: ${this.linkTo(booking)}`;

    switch (type) {
      case NotificationType.CONFIRMATION:
        if (forOwner) {
          return `Nueva reserva de "${serviceName}" en ${businessName} para el ${startTime}. Cliente: ${contact}.`;
        }
        return `Tu reserva de "${serviceName}" en ${businessName} para el ${startTime} fue confirmada.${link}`;
      case NotificationType.REMINDER_24H:
        return `Recordatorio: tu reserva de "${serviceName}" en ${businessName} es el ${startTime}.${link}`;
      case NotificationType.REMINDER_1H:
        return `Recordatorio: tu reserva de "${serviceName}" en ${businessName} es el ${startTime}.${link}`;
      case NotificationType.CANCELLATION:
        return [
          `${forOwner ? 'La' : 'Tu'} reserva de "${serviceName}" en ${businessName} para el ${startTime} fue cancelada${this.whyCancelled(booking, isDirect)}.`,
          refundCents > 0 &&
            (forOwner
              ? `Debes devolverle ${formatCents(refundCents)} a ${contact}.`
              : `El negocio te debe devolver ${formatCents(refundCents)}.`),
          isDirect &&
            booking.cancellationReason === CancellationReason.EXPIRED &&
            refundCents === 0 &&
            (forOwner
              ? 'Si sí te llegó, dilo en tu agenda: si la hora sigue libre, la reserva se recupera.'
              : 'Si sí pagaste, mándale el comprobante al negocio.'),
        ]
          .filter(Boolean)
          .join(' ');
      case NotificationType.RESCHEDULED:
        return forOwner
          ? `Cambió una reserva en ${businessName}: ahora es "${serviceName}" el ${startTime}. Cliente: ${contact}.`
          : `Tu reserva en ${businessName} cambió: ahora es "${serviceName}" el ${startTime}.${link}`;
      case NotificationType.PAYMENT_REPORTED:
        return `Nueva reserva de "${serviceName}" en ${businessName} para el ${startTime}. Cliente: ${contact}. Debe pagarte un anticipo de ${formatCents(booking.depositCents)}: cuando te llegue, confírmalo en tu agenda para que la reserva quede aprobada.`;
    }
  }

  private whyCancelled(booking: Booking, isDirect: boolean): string {
    switch (booking.cancellationReason) {
      case CancellationReason.EXPIRED:
        return isDirect
          ? ' porque el negocio no confirmó el pago a tiempo'
          : ' porque el pago no llegó a tiempo';
      case CancellationReason.PAYMENT_REJECTED:
        return isDirect
          ? ' porque el negocio no encontró el pago'
          : ' porque el pago fue rechazado';
      case CancellationReason.CUSTOMER:
        return ' por quien reservó';
      case CancellationReason.BUSINESS:
        return ' por el negocio';
      default:
        return '';
    }
  }

  private linkTo(booking: Booking): string {
    const appUrl = this.config.get<string>('APP_URL') || DEFAULT_APP_URL;
    const secret = this.config.getOrThrow<string>('JWT_SECRET');
    return `${appUrl}/r/${bookingLink(booking, secret)}`;
  }
}
