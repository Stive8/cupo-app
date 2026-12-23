import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  And,
  FindOperator,
  In,
  IsNull,
  LessThan,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { StaffMember } from '../businesses/entities/staff-member.entity';
import { rulesOf } from '../businesses/verticals';
import { BusinessesService } from '../businesses/businesses.service';
import { Schedule, workdayOf, workdayRange } from '../businesses/schedule';
import {
  addDays,
  addMonths,
  atMinute,
  dayOf,
  Range,
  weekdayOf,
} from '../common/time';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import {
  AccountsSummary,
  CreateExpenseDto,
  MonthReport,
  Movement,
  Period,
  PlaceReport,
  Totals,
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

/** Suma meses a un "YYYY-MM". */
const monthAfter = (month: string, count: number): string =>
  dayOf(addMonths(atMinute(`${month}-01`, 0), count)).slice(0, 7);

const totalsOf = (movements: Movement[]): Totals => {
  const sum = (sign: 1 | -1) =>
    movements.reduce(
      (total, { amountCents }) => total + Math.max(0, sign * amountCents),
      0,
    );
  return { inCents: sum(1), outCents: sum(-1) };
};

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(Expense)
    private readonly expensesRepository: Repository<Expense>,
    @InjectRepository(Payment)
    private readonly paymentsRepository: Repository<Payment>,
    private readonly businessesService: BusinessesService,
  ) {}

  /** Cuentas de hoy, de esta semana o de este mes, según la jornada en que se movió la plata. */
  async getSummary(
    businessId: string,
    ownerId: string,
    period: Period,
  ): Promise<AccountsSummary> {
    const business = await this.businessesService.findOneOwned(
      businessId,
      ownerId,
    );
    const to = workdayOf(business, new Date());
    const from = firstDay(period, to);
    const movements = await this.findMovements(
      businessId,
      workdayRange(business, from).startTime,
    );

    const sum = (list: Movement[]) =>
      list.reduce((total, { amountCents }) => total + amountCents, 0);
    const income = movements.filter((m) => m.amountCents > 0);
    const outcome = movements.filter((m) => m.amountCents < 0);
    const ofKind = (kind: Movement['kind']) =>
      sum(income.filter((m) => m.kind === kind));

    const dayIn = ({ at }: Movement) => workdayOf(business, at);
    const days = [...new Set(movements.map(dayIn))].map((day) => ({
      day,
      inCents: sum(income.filter((m) => dayIn(m) === day)),
      outCents: -sum(outcome.filter((m) => dayIn(m) === day)),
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

  /** Cuentas de un mes, con lo atendido por cada barbero o en cada cancha. */
  async getReport(
    businessId: string,
    ownerId: string,
    month: string,
  ): Promise<MonthReport> {
    const business = await this.businessesService.findOneOwned(
      businessId,
      ownerId,
    );
    await this.businessesService.assertPremium(businessId);
    const now = new Date();
    const previousMonth = monthAfter(month, -1);
    const range = this.monthRange(business, month);
    const before = this.monthRange(business, previousMonth);
    // Comparar medio mes con uno entero siempre diría que va mal.
    const isPartial = now >= range.startTime && now < range.endTime;
    const soFar = +before.startTime + (+now - +range.startTime);
    const previousEnd = isPartial
      ? new Date(Math.min(soFar, +before.endTime))
      : before.endTime;

    const { hasStaff } = rulesOf(business);
    const [movements, previous, places] = await Promise.all([
      this.findMovements(businessId, range.startTime, range.endTime),
      this.findMovements(businessId, before.startTime, previousEnd),
      this.findPlaces(businessId, range, hasStaff),
    ]);
    return {
      month,
      ...totalsOf(movements),
      previous: {
        month: previousMonth,
        isPartial,
        ...totalsOf(previous),
      },
      isByStaff: hasStaff,
      places,
      movements,
    };
  }

  /** De la primera jornada del mes a la última: la noche del 31 termina el 1. */
  private monthRange(business: Schedule, month: string): Range {
    const startOf = (each: string) =>
      workdayRange(business, `${each}-01`).startTime;
    return {
      startTime: startOf(month),
      endTime: startOf(monthAfter(month, 1)),
    };
  }

  /** Cuenta las reservas que ya terminaron y a las que el cliente llegó. */
  private async findPlaces(
    businessId: string,
    { startTime, endTime }: Range,
    hasStaff: boolean,
  ): Promise<PlaceReport[]> {
    const { manager } = this.paymentsRepository;
    const bookings = await manager.find(Booking, {
      where: {
        businessId,
        status: In([BookingStatus.CONFIRMED, BookingStatus.COMPLETED]),
        noShowAt: IsNull(),
        startTime: And(MoreThanOrEqual(startTime), LessThan(endTime)),
        endTime: LessThanOrEqual(new Date()),
      },
      relations: { service: true, staffMember: true },
      // Quien ya no trabaja aquí también atendió.
      withDeleted: true,
    });
    const shares = new Map(
      hasStaff
        ? (
            await manager.find(StaffMember, {
              where: { businessId },
              select: { id: true, sharePercentage: true },
              withDeleted: true,
            })
          ).map(({ id, sharePercentage }) => [id, sharePercentage ?? null])
        : [],
    );

    const places = new Map<string, PlaceReport>();
    for (const { staffMember, service, totalCents } of bookings) {
      const { id, name } = staffMember ?? service;
      const place = places.get(id) ?? {
        id,
        name,
        bookings: 0,
        soldCents: 0,
        sharePercentage: shares.get(id) ?? null,
        shareCents: null,
      };
      place.bookings += 1;
      place.soldCents += totalCents;
      places.set(id, place);
    }
    return [...places.values()]
      .map((place) => ({
        ...place,
        // A pesos completos, como todo lo que se paga.
        shareCents:
          place.sharePercentage === null
            ? null
            : Math.round((place.soldCents * place.sharePercentage) / 10_000) *
              100,
      }))
      .sort((a, b) => b.soldCents - a.soldCents);
  }

  async setShare(
    staffMemberId: string,
    ownerId: string,
    sharePercentage: number | null,
  ): Promise<void> {
    const { manager } = this.paymentsRepository;
    const member = await manager.findOne(StaffMember, {
      where: { id: staffMemberId },
      withDeleted: true,
    });
    if (!member) {
      throw new NotFoundException('No encontramos a esa persona en el equipo');
    }
    await this.businessesService.findOneOwned(member.businessId, ownerId);
    await this.businessesService.assertPremium(member.businessId);
    await manager.update(StaffMember, staffMemberId, { sharePercentage });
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
    until?: Date,
  ): Promise<Movement[]> {
    const within = until
      ? And(MoreThanOrEqual(since), LessThan(until))
      : MoreThanOrEqual(since);
    const findPayments = (
      moment: 'paidAt' | 'refundedAt',
      status: FindOperator<PaymentStatus>,
    ) =>
      this.paymentsRepository.find({
        where: {
          booking: { businessId },
          status,
          [moment]: within,
        },
        relations: { booking: { user: true } },
      });
    const [paid, refunded, expenses] = await Promise.all([
      findPayments('paidAt', In(RECEIVED)),
      findPayments('refundedAt', In([PaymentStatus.REFUNDED])),
      this.expensesRepository.find({
        where: { businessId, createdAt: within },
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
