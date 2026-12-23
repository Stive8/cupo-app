import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessesModule } from '../businesses/businesses.module';
import { Payment } from '../payments/entities/payment.entity';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { Expense } from './entities/expense.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Expense, Payment]), BusinessesModule],
  controllers: [AccountsController],
  providers: [AccountsService],
})
export class AccountsModule {}
