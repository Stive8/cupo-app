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
import { renderTemplate, type TemplateMessage } from './whatsapp-templates';
import { WhatsAppService } from './whatsapp.service';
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
    private readonly whatsApp: WhatsAppService,
  ) {}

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

  /** A quien reservó sin cuenta se le escribe al celular y al correo que dejó. */
  private async createForCustomer(
    booking: Booking,
    entries: { type: NotificationType; scheduledAt: Date }[],
    manager: EntityManager,
  ): Promise<void> {
    if (booking.userId) {
      await this.createForUser(booking.userId, booking.id, entries, manager);
      return;
    }
    const channels = [
      booking.customerPhone && NotificationChannel.WHATSAPP,
      booking.customerEmail && NotificationChannel.EMAIL,
    ].filter((channel) => !!channel);
    await manager.save(
      entries.flatMap((entry) =>
        channels.map((channel) =>
          this.build(null, booking.id, channel, entry, manager),
        ),
      ),
    );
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
        await this.whatsApp.sendTemplate(phone, message, notification.id);
      } else {
        const email = recipient ? recipient.email : booking.customerEmail;
        if (!email) {
          throw new Error('El destinatario no tiene correo');
        }
        await this.emailService.send({
          to: email,
          subject: this.buildSubject(notification.type, forOwner),
          text: renderTemplate(message),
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
        return forOwner
          ? 'Una reserva fue cancelada'
          : 'Tu reserva fue cancelada';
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
  ): TemplateMessage {
    const business = booking.business.name;
    const service = booking.staffMember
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
    const link = this.linkTo(booking);

    switch (type) {
      case NotificationType.CONFIRMATION:
        return forOwner
          ? {
              template: 'cupo_negocio_nueva_reserva',
              params: [startTime, service, business, contact],
            }
          : {
              template: 'cupo_reserva_confirmada',
              params: [service, business, startTime, link],
            };
      case NotificationType.REMINDER_24H:
      case NotificationType.REMINDER_1H:
        return {
          template: 'cupo_recordatorio',
          params: [
            startTime,
            service,
            business,
            // Lo que apartó el negocio a mano se arregla con él, no con un enlace.
            booking.byBusiness ? 'escríbele al negocio' : `entra a ${link}`,
          ],
        };
      case NotificationType.CANCELLATION:
        return {
          template: forOwner
            ? 'cupo_negocio_cancelada'
            : 'cupo_reserva_cancelada',
          params: [
            service,
            business,
            startTime,
            [
              `${this.whyCancelled(booking, isDirect)}.`,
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
              .join(' '),
          ],
        };
      case NotificationType.RESCHEDULED:
        return forOwner
          ? {
              template: 'cupo_negocio_cambiada',
              params: [business, startTime, service, contact],
            }
          : {
              template: 'cupo_reserva_cambiada',
              params: [business, startTime, service, link],
            };
      case NotificationType.PAYMENT_REPORTED:
        return {
          template: 'cupo_negocio_anticipo',
          params: [
            startTime,
            service,
            business,
            contact,
            formatCents(booking.depositCents),
          ],
        };
    }
  }

  private whyCancelled(booking: Booking, isDirect: boolean): string {
    switch (booking.cancellationReason) {
      case CancellationReason.EXPIRED:
        return isDirect
          ? 'el negocio no confirmó el pago a tiempo'
          : 'el pago no llegó a tiempo';
      case CancellationReason.PAYMENT_REJECTED:
        return isDirect
          ? 'el negocio no encontró el pago'
          : 'el pago fue rechazado';
      case CancellationReason.CUSTOMER:
        return 'la canceló quien reservó';
      case CancellationReason.BUSINESS:
        return 'la canceló el negocio';
      default:
        return 'no quedó anotado';
    }
  }

  private linkTo(booking: Booking): string {
    const appUrl = this.config.get<string>('APP_URL') || DEFAULT_APP_URL;
    const secret = this.config.getOrThrow<string>('JWT_SECRET');
    return `${appUrl}/r/${bookingLink(booking, secret)}`;
  }
}
