import { Module } from '@nestjs/common';
import { AgendaModule } from '../agenda/agenda.module';
import { BusinessesModule } from '../businesses/businesses.module';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';

@Module({
  imports: [AgendaModule, BusinessesModule],
  controllers: [StaffController],
  providers: [StaffService],
})
export class StaffModule {}
