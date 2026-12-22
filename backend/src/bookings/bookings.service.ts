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
  LessThanOrEqual,
  Repository,
} from 'typeorm';
import {
  APP_TIME_ZONE,
  CANCELLATION_WINDOW_HOURS,
  MAX_PENDING_BOOKINGS,
  PENDING_HOLD_MINUTES,
} from '../common/constants';
import {
  Business,
  BusinessStatus,
} from '../businesses/entities/business.entity';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Service } from '../services/entities/service.entity';
import { AvailabilitySlot } from '../slots/entities/availability-slot.entity';
import {
  isBookable,
  lockSlot,
  occupySlot,
  releaseSlot,
} from '../slots/slot-occupancy';
import { User } from '../users/entities/user.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  Booking,
  BookingStatus,
  CancellationReason,
} from './entities/booking.entity';
import { BookingView, BusinessStats } from './dto/booking-view.dto';
import { CreateBookingDto } from './dto/create-booking.dto';

const HOUR_MS = 60 * 60 * 1000;
const HOLD_MS = PENDING_HOLD_MINUTES * 60 * 1000;
const UPCOMING_LIMIT = 5;

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    private readonly businessesService: BusinessesService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async create(userId: string, dto: CreateBookingDto): Promise<Booking> {
    // No depender del cron: una reserva vencida no debe frenar a otro cliente.
    await this.expirePending([{ slotId: dto.slotId }, { userId }]);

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

      const slot = await lockSlot(manager, dto.slotId);
      if (!slot) {
        throw new NotFoundException('Horario no encontrado');
      }
      if (!isBookable(slot)) {
        throw new ConflictException('Este horario ya no está disponible');
      }

      const service = await manager.findOne(Service, {
        where: { id: slot.serviceId, isActive: true },
      });
      if (!service) {
        throw new NotFoundException('Servicio no encontrado');
      }

      const business = await manager.findOne(Business, {
        where: { id: slot.businessId, status: BusinessStatus.ACTIVE },
      });
      if (!business) {
        throw new NotFoundException('Negocio no encontrado');
      }

      const totalCents = service.priceCents;
      const booking = await manager.save(
        manager.create(Booking, {
          userId,
          businessId: slot.businessId,
          slotId: slot.id,
          serviceId: slot.serviceId,
          status: BookingStatus.PENDING,
          totalCents,
          depositCents: this.calculateDeposit(
            totalCents,
            business.depositPercentage,
          ),
          notes: dto.notes || null,
        }),
      );
      await occupySlot(manager, slot);
      return booking;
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
    ownerId: string,
  ): Promise<BookingView[]> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    return this.findViews({ businessId }, true);
  }

  async getBusinessStats(
    businessId: string,
    ownerId: string,
  ): Promise<BusinessStats> {
    const bookings = await this.findAllByBusiness(businessId, ownerId);
    const now = new Date();
    const dayOf = (date: Date) =>
      date.toLocaleDateString('en-CA', { timeZone: APP_TIME_ZONE });
    const count = (status: BookingStatus) =>
      bookings.filter((b) => b.status === status).length;
    const sumDeposits = (status: PaymentStatus) =>
      bookings
        .filter((b) => b.paymentStatus === status)
        .reduce((sum, b) => sum + b.depositCents, 0);
    const confirmed = bookings.filter(
      (b) => b.status === BookingStatus.CONFIRMED,
    );

    return {
      pending: count(BookingStatus.PENDING),
      confirmed: confirmed.length,
      completed: count(BookingStatus.COMPLETED),
      cancelled: count(BookingStatus.CANCELLED),
      today: bookings.filter(
        (b) =>
          (b.status === BookingStatus.CONFIRMED ||
            b.status === BookingStatus.COMPLETED) &&
          dayOf(b.startTime) === dayOf(now),
      ).length,
      depositCents: sumDeposits(PaymentStatus.APPROVED),
      refundPendingCents: sumDeposits(PaymentStatus.REFUND_PENDING),
      upcoming: confirmed
        .filter((b) => b.endTime > now)
        .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
        .slice(0, UPCOMING_LIMIT),
    };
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
        const slot = await this.findSlot(manager, booking.slotId);
        if (
          Date.now() >
          slot.startTime.getTime() - CANCELLATION_WINDOW_HOURS * HOUR_MS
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

  /** El dueño puede cancelar hasta que empiece el partido (lluvia, mantenimiento). */
  cancelByBusiness(id: string, ownerId: string): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      await this.businessesService.findOneOwned(booking.businessId, ownerId);
      this.assertCancellable(booking);

      const slot = await this.findSlot(manager, booking.slotId);
      if (slot.startTime <= new Date()) {
        throw new BadRequestException(
          'No se puede cancelar una reserva que ya empezó',
        );
      }

      await this.cancelLocked(manager, booking, CancellationReason.BUSINESS);
      await this.notificationsService.scheduleBookingCancelled(
        booking.userId,
        booking.id,
        manager,
      );
      return booking;
    });
  }

  /** Cancela una reserva ya bloqueada: libera la hora, marca devolución y anula avisos. */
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
    await releaseSlot(manager, booking.slotId);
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

    const slot = await lockSlot(manager, booking.slotId);
    if (!slot || !isBookable(slot)) return false;

    await occupySlot(manager, slot);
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
      .andWhere(
        'slot_id IN (SELECT id FROM availability_slots WHERE end_time <= now())',
      )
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

  private findSlot(
    manager: EntityManager,
    id: string,
  ): Promise<AvailabilitySlot> {
    return manager.findOneOrFail(AvailabilitySlot, {
      where: { id },
      withDeleted: true,
    });
  }

  /** Redondea a pesos completos: en Colombia no circulan centavos. */
  private calculateDeposit(totalCents: number, percentage: number): number {
    const pesos = Math.round((totalCents * percentage) / 100 / 100);
    return Math.min(totalCents, Math.max(1, pesos) * 100);
  }

  private async findViews(
    where: FindOptionsWhere<Booking>,
    includeCustomer = false,
  ): Promise<BookingView[]> {
    const bookings = await this.bookingsRepository.find({
      where,
      relations: {
        slot: true,
        service: true,
        business: true,
        user: includeCustomer,
      },
      // Una reserva conserva sus datos aunque el horario o el negocio se eliminen.
      withDeleted: true,
      order: { createdAt: 'DESC' },
    });
    const payments = bookings.length
      ? await this.dataSource.manager.find(Payment, {
          where: { bookingId: In(bookings.map((b) => b.id)) },
          order: { createdAt: 'ASC' },
        })
      : [];
    const paymentByBooking = new Map(
      payments.map((p) => [p.bookingId, p.status]),
    );

    return bookings.map((b) => ({
      id: b.id,
      userId: b.userId,
      businessId: b.businessId,
      slotId: b.slotId,
      serviceId: b.serviceId,
      status: b.status,
      cancellationReason: b.cancellationReason,
      totalCents: b.totalCents,
      depositCents: b.depositCents,
      notes: b.notes,
      createdAt: b.createdAt,
      cancelledAt: b.cancelledAt,
      expiresAt:
        b.status === BookingStatus.PENDING
          ? new Date(b.createdAt.getTime() + HOLD_MS)
          : null,
      startTime: b.slot.startTime,
      endTime: b.slot.endTime,
      serviceName: b.service.name,
      businessName: b.business.name,
      businessCity: b.business.city,
      businessAddress: b.business.address,
      paymentStatus: paymentByBooking.get(b.id) ?? null,
      ...(includeCustomer && {
        customer: {
          fullName: b.user.fullName,
          email: b.user.email,
          phone: b.user.phone,
        },
      }),
    }));
  }
}
