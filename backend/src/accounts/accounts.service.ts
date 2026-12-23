import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOperator, In, MoreThanOrEqual, Repository } from 'typeorm';
import { BusinessesService } from '../businesses/businesses.service';
import { addDays, atMinute, dayOf, weekdayOf } from '../common/time';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import {
  AccountsSummary,
  CreateExpenseDto,
  Movement,
  Period,
} from './dto/accounts.dto';
import { Expense } from './entities/expense.entity';

/** Dinero que entró, aunque después se haya devuelto. */
const RECEIVED = [
  PaymentStatus.APPROVED,
  PaymentStatus.REFUND_PENDING,
  PaymentStatus.REFUNDED,
];

function firstDay(period: Period, today: string): string {
  if (period === 'day') return today;
  if (period === 'month') return `${today.slice(0, 8)}01`;
  // La semana empieza el lunes.
  return addDays(today, -((weekdayOf(today) + 6) % 7));
}

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(Expense)
    private readonly expensesRepository: Repository<Expense>,
    @InjectRepository(Payment)
    private readonly paymentsRepository: Repository<Payment>,
    private readonly businessesService: BusinessesService,
  ) {}

  /** Cuentas de hoy, de esta semana o de este mes, según el día en que se movió la plata. */
  async getSummary(
    businessId: string,
    ownerId: string,
    period: Period,
  ): Promise<AccountsSummary> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    const to = dayOf(new Date());
    const from = firstDay(period, to);
    const movements = await this.findMovements(businessId, atMinute(from, 0));

    const sum = (list: Movement[]) =>
      list.reduce((total, { amountCents }) => total + amountCents, 0);
    const income = movements.filter((m) => m.amountCents > 0);
    const outcome = movements.filter((m) => m.amountCents < 0);
    const ofKind = (kind: Movement['kind']) =>
      sum(income.filter((m) => m.kind === kind));

    const days = [...new Set(movements.map((m) => dayOf(m.at)))].map((day) => ({
      day,
      inCents: sum(income.filter((m) => dayOf(m.at) === day)),
      outCents: -sum(outcome.filter((m) => dayOf(m.at) === day)),
    }));

    return {
      from,
      to,
      inCents: sum(income),
      outCents: -sum(outcome),
      byProvider: {
        cash: ofKind('cash'),
        transfer: ofKind('transfer'),
        wompi: ofKind('wompi'),
        direct: ofKind('direct'),
      },
      movements: period === 'day' ? movements : [],
      days: period === 'day' ? [] : days,
    };
  }

  async createExpense(
    businessId: string,
    ownerId: string,
    dto: CreateExpenseDto,
  ): Promise<Expense> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    return this.expensesRepository.save(
      this.expensesRepository.create({ ...dto, businessId }),
    );
  }

  async removeExpense(id: string, ownerId: string): Promise<void> {
    const expense = await this.expensesRepository.findOne({ where: { id } });
    if (!expense) {
      throw new NotFoundException('Gasto no encontrado');
    }
    await this.businessesService.findOneOwned(expense.businessId, ownerId);
    await this.expensesRepository.softRemove(expense);
  }

  private async findMovements(
    businessId: string,
    since: Date,
  ): Promise<Movement[]> {
    const findPayments = (
      moment: 'paidAt' | 'refundedAt',
      status: FindOperator<PaymentStatus>,
    ) =>
      this.paymentsRepository.find({
        where: {
          booking: { businessId },
          status,
          [moment]: MoreThanOrEqual(since),
        },
        relations: { booking: { user: true } },
      });
    const [paid, refunded, expenses] = await Promise.all([
      findPayments('paidAt', In(RECEIVED)),
      findPayments('refundedAt', In([PaymentStatus.REFUNDED])),
      this.expensesRepository.find({
        where: { businessId, createdAt: MoreThanOrEqual(since) },
      }),
    ]);
    const nameOf = ({ booking }: Payment) =>
      booking.user?.fullName ?? booking.customerName;

    return [
      ...paid.map((payment) => ({
        id: payment.id,
        at: payment.paidAt!,
        kind: payment.provider,
        amountCents: payment.amountCents,
        customerName: nameOf(payment),
        category: null,
      })),
      ...refunded.map((payment) => ({
        id: payment.id,
        at: payment.refundedAt!,
        kind: 'refund' as const,
        amountCents: -payment.amountCents,
        customerName: nameOf(payment),
        category: null,
      })),
      ...expenses.map((expense) => ({
        id: expense.id,
        at: expense.createdAt,
        kind: 'expense' as const,
        amountCents: -expense.amountCents,
        customerName: null,
        category: expense.category,
      })),
    ].sort((a, b) => +b.at - +a.at);
  }
}
