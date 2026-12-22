import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, LessThanOrEqual, Not, Repository } from 'typeorm';
import { Resend } from 'resend';
import { Twilio } from 'twilio';
import { APP_TIME_ZONE } from '../common/constants';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { User } from '../users/entities/user.entity';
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
  private readonly resendClient: Resend | null;
  private dispatching = false;

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {
    const twilioSid = this.config.get<string>('TWILIO_ACCOUNT_SID');
    const twilioToken = this.config.get<string>('TWILIO_AUTH_TOKEN');
    this.twilioClient =
      twilioSid && twilioToken ? new Twilio(twilioSid, twilioToken) : null;

    const resendApiKey = this.config.get<string>('RESEND_API_KEY');
    this.resendClient = resendApiKey ? new Resend(resendApiKey) : null;
  }

  /** Avisa al cliente (con recordatorios) y al dueño del negocio. */
  async scheduleBookingConfirmed(
    recipients: { customerId: string; ownerId: string },
    bookingId: string,
    slotStartTime: Date,
    manager: EntityManager,
  ): Promise<void> {
    const now = new Date();
    const entries: { type: NotificationType; scheduledAt: Date }[] = [
      { type: NotificationType.CONFIRMATION, scheduledAt: now },
    ];

    const reminder24h = new Date(slotStartTime.getTime() - REMINDER_24H_MS);
    if (reminder24h > now) {
      entries.push({
        type: NotificationType.REMINDER_24H,
        scheduledAt: reminder24h,
      });
    }

    const reminder1h = new Date(slotStartTime.getTime() - REMINDER_1H_MS);
    if (reminder1h > now) {
      entries.push({
        type: NotificationType.REMINDER_1H,
        scheduledAt: reminder1h,
      });
    }

    await this.createForBothChannels(
      recipients.customerId,
      bookingId,
      entries,
      manager,
    );
    await this.createForBothChannels(
      recipients.ownerId,
      bookingId,
      [{ type: NotificationType.CONFIRMATION, scheduledAt: now }],
      manager,
    );
  }

  async scheduleBookingCancelled(
    userId: string,
    bookingId: string,
    manager: EntityManager,
  ): Promise<void> {
    await this.createForBothChannels(
      userId,
      bookingId,
      [{ type: NotificationType.CANCELLATION, scheduledAt: new Date() }],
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

  private async createForBothChannels(
    userId: string,
    bookingId: string,
    entries: { type: NotificationType; scheduledAt: Date }[],
    manager: EntityManager,
  ): Promise<void> {
    const rows = entries.flatMap((entry) =>
      [NotificationChannel.WHATSAPP, NotificationChannel.EMAIL].map((channel) =>
        manager.create(Notification, {
          userId,
          bookingId,
          channel,
          type: entry.type,
          status: NotificationStatus.PENDING,
          scheduledAt: entry.scheduledAt,
          sentAt: null,
        }),
      ),
    );
    await manager.save(rows);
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
          relations: { business: true, service: true, slot: true, user: true },
          withDeleted: true,
        }),
        this.usersRepository.findOne({ where: { id: notification.userId } }),
      ]);

      if (!booking || !recipient) {
        throw new Error('Booking o destinatario no encontrado');
      }

      const isReminder =
        notification.type === NotificationType.REMINDER_24H ||
        notification.type === NotificationType.REMINDER_1H;
      if (isReminder && booking.status !== BookingStatus.CONFIRMED) {
        notification.status = NotificationStatus.CANCELLED;
        await this.notificationsRepository.save(notification);
        return;
      }

      const forOwner = recipient.id === booking.business.ownerId;
      const message = this.buildMessage(notification.type, booking, forOwner);

      if (notification.channel === NotificationChannel.WHATSAPP) {
        if (!this.twilioClient) {
          throw new Error(
            'Twilio no está configurado (TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN)',
          );
        }
        if (!recipient.phone) {
          throw new Error('El destinatario no tiene teléfono registrado');
        }
        await this.twilioClient.messages.create({
          from: `whatsapp:${this.config.get<string>('TWILIO_WHATSAPP_FROM')}`,
          to: `whatsapp:${recipient.phone}`,
          body: message,
        });
      } else {
        if (!this.resendClient) {
          throw new Error('Resend no está configurado (RESEND_API_KEY)');
        }
        // Resend no lanza excepciones: devuelve el error en la respuesta.
        const { error } = await this.resendClient.emails.send({
          from: this.config.get<string>('RESEND_FROM_EMAIL') ?? '',
          to: recipient.email,
          subject: this.buildSubject(notification.type, forOwner),
          text: message,
        });
        if (error) {
          throw new Error(`Resend: ${error.message}`);
        }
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
    }
  }

  private buildMessage(
    type: NotificationType,
    booking: Booking,
    forOwner: boolean,
  ): string {
    const businessName = booking.business.name;
    const serviceName = booking.service.name;
    const startTime = booking.slot.startTime.toLocaleString('es-CO', {
      timeZone: APP_TIME_ZONE,
      dateStyle: 'full',
      timeStyle: 'short',
    });

    switch (type) {
      case NotificationType.CONFIRMATION:
        if (forOwner) {
          const contact = [booking.user.fullName, booking.user.phone]
            .filter(Boolean)
            .join(', ');
          return `Nueva reserva de "${serviceName}" en ${businessName} para el ${startTime}. Cliente: ${contact}.`;
        }
        return `Tu reserva de "${serviceName}" en ${businessName} para el ${startTime} fue confirmada.`;
      case NotificationType.REMINDER_24H:
        return `Recordatorio: tu reserva de "${serviceName}" en ${businessName} es en 24 horas (${startTime}).`;
      case NotificationType.REMINDER_1H:
        return `Recordatorio: tu reserva de "${serviceName}" en ${businessName} es en 1 hora (${startTime}).`;
      case NotificationType.CANCELLATION:
        return `${forOwner ? 'Una' : 'Tu'} reserva de "${serviceName}" en ${businessName} para el ${startTime} fue cancelada.`;
    }
  }
}
