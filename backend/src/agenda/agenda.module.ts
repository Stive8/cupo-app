import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { AgendaController } from './agenda.controller';
import { AgendaService } from './agenda.service';
import { AvailabilityService } from './availability.service';

@Module({
  imports: [BusinessesModule],
  controllers: [AgendaController],
  providers: [AgendaService, AvailabilityService],
  exports: [AvailabilityService],
})
export class AgendaModule {}
