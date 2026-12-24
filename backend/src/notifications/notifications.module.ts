import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { User } from '../users/entities/user.entity';
import { Notification } from './entities/notification.entity';
import { EmailService } from './email.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { WhatsAppWebhookService } from './whatsapp-webhook.service';
import { WhatsAppService } from './whatsapp.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, Booking, User])],
  controllers: [NotificationsController, WhatsAppWebhookController],
  providers: [
    EmailService,
    NotificationsService,
    WhatsAppService,
    WhatsAppWebhookService,
  ],
  exports: [EmailService, NotificationsService, WhatsAppService],
})
export class NotificationsModule {}
