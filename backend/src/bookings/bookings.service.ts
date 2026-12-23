import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  In,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  Repository,
} from 'typeorm';
import { AvailabilityService } from '../agenda/availability.service';
import { quote } from '../agenda/turns';
import {
  CANCELLATION_WINDOW_HOURS,
  MAX_ADVANCE_DAYS,
  MAX_PENDING_BOOKINGS,
  PENDING_HOLD_MINUTES,
} from '../common/constants';
import {
  Business,
  BusinessStatus,
} from '../businesses/entities/business.entity';
import { addDays, atMinute, dayOf, MINUTE_MS } from '../common/time';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Service } from '../services/entities/service.entity';
import { User } from '../users/entities/user.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  Booking,
  BookingStatus,
  CancellationReason,
} from './entities/booking.entity';
import {
  BookingView,
  BusinessTasks,
  CustomerSummary,
  MoveOption,
} from './dto/booking-view.dto';
import {
  CreateBookingDto,
  CreateManualBookingDto,
  ListBookingsQueryDto,
  RescheduleBookingDto,
} from './dto/create-booking.dto';

const HOUR_MS = 60 * MINUTE_MS;
const HOLD_MS = PENDING_HOLD_MINUTES * MINUTE_MS;
/** Un cobro olvidado deja de recordarse después de estos días. */
const COLLECT_REMINDER_DAYS = 7;
const PLAYED_OR_BOOKED = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    private readonly businessesService: BusinessesService,
    private readonly notificationsService: NotificationsService,
    private readonly availability: AvailabilityService,
  ) {}

  async create(userId: string, dto: CreateBookingDto): Promise<Booking> {
    const lastDay = addDays(dayOf(new Date()), MAX_ADVANCE_DAYS);
    if (dayOf(new Date(dto.startTime)) > lastDay) {
      throw new BadRequestException(
        `Puedes reservar hasta con ${MAX_ADVANCE_DAYS} días de anticipación`,
      );
    }
    // No depender del cron: una reserva vencida no debe frenar a otro cliente.
    await this.expirePending([{ serviceId: dto.serviceId }, { userId }]);

    return this.dataSource.transaction(async (manager) => {
      // Bloquear al usuario serializa sus reservas y hace exacto el límite.
      await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'for_no_key_update' },
      });
      const pending = await manager.count(Booking, {
        where: { userId, status: BookingStatus.PENDING },
      });
      if (pending >= MAX_PENDING_BOOKINGS) {
        throw new ConflictException(
          `Tienes ${pending} reservas sin pagar. Paga o cancela una para reservar otra`,
        );
      }

      const service = await this.availability.lockService(
        manager,
        dto.serviceId,
      );
      const business = await manager.findOne(Business, {
        where: { id: service.businessId, status: BusinessStatus.ACTIVE },
      });
      if (!business) {
        throw new NotFoundException('Negocio no encontrado');
      }
      const range = await this.claimRange(manager, business, service, dto);
      if (range.startTime <= new Date()) {
        throw new ConflictException('Esta hora ya pasó');
      }

      return this.availability.saveBooking(
        manager,
        manager.create(Booking, {
          ...range,
          userId,
          businessId: business.id,
          serviceId: service.id,
          status: BookingStatus.PENDING,
          depositCents: this.calculateDeposit(
            range.totalCents,
            business.depositPercentage,
          ),
          notes: dto.notes || null,
        }),
      );
    });
  }

  /** El negocio aparta un turno para alguien que llamó o llegó. Queda en firme. */
  async createByBusiness(
    businessId: string,
    userId: string,
    dto: CreateManualBookingDto,
  ): Promise<Booking> {
    const business = await this.businessesService.findOneManaged(
      businessId,
      userId,
    );
    await this.expirePending([{ serviceId: dto.serviceId }]);

    return this.dataSource.transaction(async (manager) => {
      const service = await this.availability.lockService(
        manager,
        dto.serviceId,
      );
      if (service.businessId !== businessId) {
        throw new NotFoundException('Cancha no encontrada');
      }
      const range = await this.claimRange(manager, business, service, dto);
      const booking = await this.availability.saveBooking(
        manager,
        manager.create(Booking, {
          ...range,
          userId: null,
          customerName: dto.customerName,
          customerPhone: dto.customerPhone ?? null,
          businessId,
          serviceId: service.id,
          status: BookingStatus.CONFIRMED,
          depositCents: 0,
          notes: dto.notes || null,
        }),
      );
      await this.notificationsService.scheduleReminders(booking, manager);
      return booking;
    });
  }

  /** Horas de un día a las que se puede pasar una reserva, con su precio. */
  async getMoveOptions(
    id: string,
    userId: string,
    day: string,
  ): Promise<MoveOption[]> {
    const booking = await this.findById(id);
    const business = await this.businessesService.findOneManaged(
      booking.businessId,
      userId,
    );
    const services = await this.availability.turnsBetween(
      business,
      day,
      1,
      booking.id,
    );
    const now = new Date();

    return services.flatMap(({ service, turns }) => {
      const count = this.turnsIn(booking, service);
      const free = new Set(
        turns
          .filter((turn) => turn.status === 'free')
          .map((turn) => turn.startTime.getTime()),
      );
      const stepMs = service.durationMinutes * MINUTE_MS;
      return turns
        .filter((turn) => turn.startTime > now)
        .filter((turn) =>
          Array.from({ length: count }, (_, i) =>
            free.has(turn.startTime.getTime() + i * stepMs),
          ).every(Boolean),
        )
        .flatMap(
          (turn) => quote(business, service, turn.startTime, count) ?? [],
        )
        .map((range) => ({
          ...range,
          serviceId: service.id,
          serviceName: service.name,
        }))
        .filter(
          (option) =>
            option.serviceId !== booking.serviceId ||
            option.startTime.getTime() !== booking.startTime.getTime(),
        );
    });
  }

  /** Pasa una reserva a otra hora o cancha, y le pone el precio de esa hora. */
  async reschedule(
    id: string,
    userId: string,
    dto: RescheduleBookingDto,
  ): Promise<Booking> {
    await this.expirePending([{ serviceId: dto.serviceId }]);

    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      const business = await this.businessesService.findOneManaged(
        booking.businessId,
        userId,
      );
      if (
        booking.status !== BookingStatus.CONFIRMED ||
        booking.startTime <= new Date()
      ) {
        throw new ConflictException(
          'Solo se puede cambiar la hora de una reserva confirmada que no ha empezado',
        );
      }
      const service = await this.availability.lockService(
        manager,
        dto.serviceId,
      );
      if (service.businessId !== booking.businessId) {
        throw new NotFoundException('Cancha no encontrada');
      }
      const range = await this.claimRange(
        manager,
        business,
        service,
        { startTime: dto.startTime, turns: this.turnsIn(booking, service) },
        booking.id,
      );
      if (range.startTime <= new Date()) {
        throw new ConflictException('Esta hora ya pasó');
      }
      Object.assign(booking, range, { serviceId: service.id });
      await this.availability.saveBooking(manager, booking);
      await this.notificationsService.scheduleBookingRescheduled(
        booking,
        manager,
      );
      return booking;
    });
  }

  /** Marca que el cliente no llegó, o quita la marca. */
  async setNoShow(
    id: string,
    userId: string,
    noShow: boolean,
  ): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      await this.businessesService.findOneManaged(booking.businessId, userId);
      if (
        !PLAYED_OR_BOOKED.includes(booking.status) ||
        booking.startTime > new Date()
      ) {
        throw new ConflictException(
          'Solo se puede marcar cuando el partido ya empezó',
        );
      }
      booking.noShowAt = noShow ? new Date() : null;
      return manager.save(booking);
    });
  }

  async findById(id: string): Promise<Booking> {
    const booking = await this.bookingsRepository.findOne({ where: { id } });
    if (!booking) {
      throw new NotFoundException('Reserva no encontrada');
    }
    return booking;
  }

  findAllByUser(userId: string): Promise<BookingView[]> {
    return this.findViews({ userId });
  }

  async findAllByBusiness(
    businessId: string,
    userId: string,
    query: ListBookingsQueryDto = {},
  ): Promise<BookingView[]> {
    await this.businessesService.findOneManaged(businessId, userId);
    if (query.day) {
      return this.findViews(
        {
          businessId,
          status: In([BookingStatus.PENDING, ...PLAYED_OR_BOOKED]),
          startTime: LessThan(atMinute(addDays(query.day, 1), 0)),
          endTime: MoreThan(atMinute(query.day, 0)),
        },
        true,
      );
    }
    if (query.upcoming) {
      return this.findViews(
        {
          businessId,
          status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
          endTime: MoreThan(new Date()),
        },
        true,
      );
    }
    return this.findViews({ businessId }, true);
  }

  async getTasks(businessId: string, userId: string): Promise<BusinessTasks> {
    await this.businessesService.findOneManaged(businessId, userId);
    const now = new Date();
    const oldest = new Date(
      now.getTime() - COLLECT_REMINDER_DAYS * 24 * HOUR_MS,
    );
    const refunds = await this.dataSource.manager.find(Payment, {
      where: { status: PaymentStatus.REFUND_PENDING, booking: { businessId } },
      select: { id: true, bookingId: true },
    });
    const [started, refund] = await Promise.all([
      this.findViews(
        {
          businessId,
          status: In(PLAYED_OR_BOOKED),
          startTime: LessThanOrEqual(now),
          endTime: MoreThan(oldest),
        },
        true,
      ),
      refunds.length
        ? this.findViews({ id: In(refunds.map((p) => p.bookingId)) }, true)
        : [],
    ]);
    return { collect: started.filter((b) => b.balanceCents > 0), refund };
  }

  /** Los clientes salen de las reservas; el celular identifica a cada uno. */
  async getCustomers(
    businessId: string,
    userId: string,
  ): Promise<CustomerSummary[]> {
    await this.businessesService.findOneManaged(businessId, userId);
    const bookings = await this.findViews(
      {
        businessId,
        status: In([BookingStatus.PENDING, ...PLAYED_OR_BOOKED]),
      },
      true,
    );
    const now = new Date();
    const customers = new Map<string, CustomerSummary>();
    for (const booking of bookings) {
      const { fullName, phone } = booking.customer!;
      const key = phone ?? booking.userId ?? fullName.toLowerCase();
      const customer = customers.get(key) ?? {
        key,
        fullName,
        phone,
        bookings: 0,
        noShows: 0,
        next: null,
      };
      // Vienen por hora: la última reserva deja el nombre más reciente.
      customer.fullName = fullName;
      customer.bookings += 1;
      if (booking.noShow) customer.noShows += 1;
      if (!customer.next && booking.startTime > now) customer.next = booking;
      customers.set(key, customer);
    }
    return [...customers.values()].sort((a, b) =>
      a.fullName.localeCompare(b.fullName, 'es'),
    );
  }

  cancelByCustomer(id: string, userId: string): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      if (booking.userId !== userId) {
        throw new ForbiddenException('No tienes acceso a esta reserva');
      }
      this.assertCancellable(booking);

      // El plazo protege reservas pagadas; una sin pagar se puede soltar siempre.
      if (booking.status === BookingStatus.CONFIRMED) {
        if (
          Date.now() >
          booking.startTime.getTime() - CANCELLATION_WINDOW_HOURS * HOUR_MS
        ) {
          throw new BadRequestException(
            `Solo se puede cancelar hasta ${CANCELLATION_WINDOW_HOURS}h antes del inicio`,
          );
        }
      }

      await this.cancelLocked(manager, booking, CancellationReason.CUSTOMER);
      const business = await manager.findOneOrFail(Business, {
        where: { id: booking.businessId },
        withDeleted: true,
      });
      await this.notificationsService.scheduleBookingCancelled(
        business.ownerId,
        booking.id,
        manager,
      );
      return booking;
    });
  }

  /**
   * El negocio puede cancelar hasta que empiece el partido (lluvia,
   * mantenimiento). Lo que apartó a mano lo puede soltar también después, por
   * si se equivocó de turno.
   */
  cancelByBusiness(id: string, userId: string): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      await this.businessesService.findOneManaged(booking.businessId, userId);
      this.assertCancellable(booking);
      if (booking.userId && booking.startTime <= new Date()) {
        throw new BadRequestException(
          'No se puede cancelar una reserva que ya empezó',
        );
      }

      await this.cancelLocked(manager, booking, CancellationReason.BUSINESS);
      if (booking.userId) {
        await this.notificationsService.scheduleBookingCancelled(
          booking.userId,
          booking.id,
          manager,
        );
      }
      return booking;
    });
  }

  /** Cancela una reserva ya bloqueada: suelta la hora, marca devolución y anula avisos. */
  async cancelLocked(
    manager: EntityManager,
    booking: Booking,
    reason: CancellationReason,
  ): Promise<void> {
    booking.status = BookingStatus.CANCELLED;
    booking.cancelledAt = new Date();
    booking.cancellationReason = reason;
    await manager.save(booking);
    await manager.update(
      Payment,
      { bookingId: booking.id, status: PaymentStatus.APPROVED },
      { status: PaymentStatus.REFUND_PENDING },
    );
    await this.notificationsService.cancelPending(booking.id, manager);
  }

  /**
   * Un pago puede aprobarse después de vencer la reserva (PSE tarda). Si la hora
   * sigue libre se recupera; devuelve false si ya no se puede.
   */
  async reviveLocked(
    manager: EntityManager,
    booking: Booking,
  ): Promise<boolean> {
    const recoverable =
      booking.status === BookingStatus.CANCELLED &&
      (booking.cancellationReason === CancellationReason.EXPIRED ||
        booking.cancellationReason === CancellationReason.PAYMENT_REJECTED);
    if (!recoverable) return false;

    if (booking.startTime <= new Date()) return false;
    const service = await manager.findOne(Service, {
      where: { id: booking.serviceId, isActive: true },
      lock: { mode: 'for_no_key_update' },
    });
    if (
      !service ||
      !(await this.availability.isFree(manager, service.id, booking))
    ) {
      return false;
    }
    booking.cancelledAt = null;
    booking.cancellationReason = null;
    return true;
  }

  async lockBooking(manager: EntityManager, id: string): Promise<Booking> {
    const booking = await manager.findOne(Booking, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!booking) {
      throw new NotFoundException('Reserva no encontrada');
    }
    return booking;
  }

  isHoldExpired(booking: Booking): boolean {
    return booking.createdAt.getTime() + HOLD_MS <= Date.now();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async runMaintenance(): Promise<void> {
    try {
      await this.expirePending([{}]);
      await this.completeFinished();
    } catch (error) {
      this.logger.error(
        'Falló el mantenimiento de reservas',
        (error as Error).stack,
      );
    }
  }

  /** Cancela las reservas sin pagar cuyo plazo venció. */
  async expirePending(filters: FindOptionsWhere<Booking>[]): Promise<void> {
    const createdAt = LessThanOrEqual(new Date(Date.now() - HOLD_MS));
    const overdue = await this.bookingsRepository.find({
      select: { id: true },
      where: filters.map((filter) => ({
        ...filter,
        status: BookingStatus.PENDING,
        createdAt,
      })),
    });

    for (const { id } of overdue) {
      await this.dataSource.transaction(async (manager) => {
        const booking = await this.lockBooking(manager, id);
        // Pudo pagarse o cancelarse mientras esperaba el bloqueo.
        if (booking.status === BookingStatus.PENDING) {
          await this.cancelLocked(manager, booking, CancellationReason.EXPIRED);
        }
      });
    }
  }

  /** Marca como completadas las reservas confirmadas cuyo horario ya terminó. */
  async completeFinished(): Promise<void> {
    await this.bookingsRepository
      .createQueryBuilder()
      .update()
      .set({ status: BookingStatus.COMPLETED })
      .where('status = :status', { status: BookingStatus.CONFIRMED })
      .andWhere('end_time <= now()')
      .execute();
  }

  private assertCancellable(booking: Booking): void {
    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.CONFIRMED
    ) {
      throw new ConflictException('Esta reserva no se puede cancelar');
    }
  }

  /** Revisa que la hora exista en el horario y siga libre, y le pone precio. */
  private async claimRange(
    manager: EntityManager,
    business: Business,
    service: Service,
    dto: { startTime: string; turns?: number },
    exceptBookingId?: string,
  ): Promise<{ startTime: Date; endTime: Date; totalCents: number }> {
    const range = quote(
      business,
      service,
      new Date(dto.startTime),
      dto.turns ?? 1,
    );
    if (!range) {
      throw new BadRequestException(
        'Esa hora no está en el horario del negocio',
      );
    }
    const isFree =
      range.endTime > new Date() &&
      (await this.availability.isFree(
        manager,
        service.id,
        range,
        exceptBookingId,
      ));
    if (!isFree) {
      throw new ConflictException('Esta hora ya no está disponible');
    }
    return range;
  }

  /** Turnos de esa cancha que ocupa la reserva; cero si no cuadran. */
  private turnsIn(booking: Booking, service: Service): number {
    const minutes = (+booking.endTime - +booking.startTime) / MINUTE_MS;
    const turns = minutes / service.durationMinutes;
    return Number.isInteger(turns) ? turns : 0;
  }

  /** Redondea a pesos completos: en Colombia no circulan centavos. */
  private calculateDeposit(totalCents: number, percentage: number): number {
    const pesos = Math.round((totalCents * percentage) / 100 / 100);
    return Math.min(totalCents, Math.max(1, pesos) * 100);
  }

  private async findViews(
    where: FindOptionsWhere<Booking>,
    forBusiness = false,
  ): Promise<BookingView[]> {
    const bookings = await this.bookingsRepository.find({
      where,
      relations: { service: true, business: true, user: forBusiness },
      // Una reserva conserva sus datos aunque la cancha o el negocio se eliminen.
      withDeleted: true,
      order: { startTime: 'ASC' },
    });
    const payments = bookings.length
      ? await this.dataSource.manager.find(Payment, {
          where: { bookingId: In(bookings.map((b) => b.id)) },
          order: { createdAt: 'ASC' },
        })
      : [];
    const paymentsOf = new Map<string, Payment[]>();
    for (const payment of payments) {
      const list = paymentsOf.get(payment.bookingId) ?? [];
      paymentsOf.set(payment.bookingId, [...list, payment]);
    }

    return bookings.map((b) => {
      const own = paymentsOf.get(b.id) ?? [];
      const sum = (status: PaymentStatus) =>
        own
          .filter((p) => p.status === status)
          .reduce((total, p) => total + p.amountCents, 0);
      const paidCents = sum(PaymentStatus.APPROVED);
      const refundCents = sum(PaymentStatus.REFUND_PENDING);
      const owes = PLAYED_OR_BOOKED.includes(b.status) && !b.noShowAt;

      return {
        id: b.id,
        userId: b.userId,
        businessId: b.businessId,
        serviceId: b.serviceId,
        status: b.status,
        cancellationReason: b.cancellationReason,
        totalCents: b.totalCents,
        depositCents: b.depositCents,
        paidCents,
        balanceCents: owes ? Math.max(0, b.totalCents - paidCents) : 0,
        refundCents,
        notes: b.notes,
        createdAt: b.createdAt,
        cancelledAt: b.cancelledAt,
        expiresAt:
          b.status === BookingStatus.PENDING
            ? new Date(b.createdAt.getTime() + HOLD_MS)
            : null,
        startTime: b.startTime,
        endTime: b.endTime,
        noShow: b.noShowAt !== null,
        serviceName: b.service.name,
        businessName: b.business.name,
        businessCity: b.business.city,
        businessAddress: b.business.address,
        paymentStatus: refundCents
          ? PaymentStatus.REFUND_PENDING
          : (own.at(-1)?.status ?? null),
        ...(forBusiness && {
          customer: {
            fullName: b.user?.fullName ?? b.customerName ?? 'Sin nombre',
            email: b.user?.email ?? null,
            phone: b.user?.phone ?? b.customerPhone,
          },
        }),
      };
    });
  }
}
