import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { PremiumController } from './premium.controller';
import { PremiumService } from './premium.service';

@Module({
  imports: [BusinessesModule],
  controllers: [PremiumController],
  providers: [PremiumService],
})
export class PremiumModule {}
