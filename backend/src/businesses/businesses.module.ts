import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from './entities/business.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { BusinessReviewsService } from './business-reviews.service';
import { BusinessesService } from './businesses.service';
import { BusinessesController } from './businesses.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Business]), NotificationsModule],
  controllers: [BusinessesController],
  providers: [BusinessesService, BusinessReviewsService],
  exports: [BusinessesService],
})
export class BusinessesModule {}
