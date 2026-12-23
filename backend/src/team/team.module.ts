import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BusinessesModule } from '../businesses/businesses.module';
import { BusinessMember } from './entities/business-member.entity';
import { TeamController } from './team.controller';
import { TeamService } from './team.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([BusinessMember]),
    BusinessesModule,
    AuthModule,
  ],
  controllers: [TeamController],
  providers: [TeamService],
})
export class TeamModule {}
