import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  In,
  IsNull,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  Not,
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
import { lockContact } from '../common/lock-contact';
import {
  addDays,
  atMinute,
  dayOf,
  lastBookableDay,
  MINUTE_MS,
} from '../common/time';
import { formatCents } from '../common/money';
import {
  Payment,
  PaymentProvider,
  PaymentStatus,
} from '../payments/entities/payment.entity';
import { Service } from '../services/entities/service.entity';
import { User } from '../users/entities/user.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { bookingIdOf, bookingLink, isBookingLink } from './booking-link';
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
  OwnBookingView,
} from './dto/booking-view.dto';
import {
  CancelBookingDto,
  CorrectPhoneDto,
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

const isSameKind = (a: Service, b: Service) =>
  a.kind === b.kind && a.durationMinutes === b.durationMinutes;

@Injectable()
export class BookingsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    private readonly businessesService: BusinessesService,
    private readonly notificationsService: NotificationsService,
    private readonly availability: AvailabilityService,
  ) {}

  /**
   * Reserva desde la app, sin cuenta. Entre las canchas que le sirven asigna la
   * primera libre, y devuelve el código de su enlace privado.
   */
  async create(dto: CreateBookingDto): Promise<Booking & { link: string }> {
    this.assertWithinAdvance(new Date(dto.startTime));
    const serviceIds = [...new Set(dto.serviceIds)].sort();
    const { customerPhone } = dto;
    // No depender del cron: una reserva vencida no debe frenar a otro cliente.
    await this.expirePending([
      { serviceId: In(serviceIds) },
      { customerPhone, byBusiness: false },
    ]);

    return this.dataSource.transaction(async (manager) => {
      // Poner en fila las reservas de un celular hace exacto el límite.
      await lockContact(manager, customerPhone);
      const pending = await manager.count(Booking, {
        where: { customerPhone, status: BookingStatus.PENDING },
      });
      if (pending >= MAX_PENDING_BOOKINGS) {
        throw new ConflictException(
          `Ese celular tiene ${pending} reservas sin pagar. Paga una o espera ${PENDING_HOLD_MINUTES} minutos`,
        );
      }

      const { business, service, range } = await this.claimAny(
        manager,
        serviceIds,
        dto,
      );

      const booking = await this.availability.saveBooking(
        manager,
        manager.create(Booking, {
          ...range,
          userId: null,
          customerName: dto.customerName,
          customerPhone,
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
      return Object.assign(booking, { link: this.linkOf(booking) });
    });
  }

  /** Aparta la primera cancha libre; las bloquea siempre en el mismo orden. */
  private async claimAny(
    manager: EntityManager,
    serviceIds: string[],
    dto: { startTime: string; turns?: number; totalCents?: number },
  ) {
    const { businessId } =
      (await manager.findOne(Service, {
        where: { id: In(serviceIds), isActive: true },
      })) ?? {};
    const business =
      businessId &&
      (await manager.findOne(Business, {
        where: { id: businessId, status: BusinessStatus.ACTIVE },
      }));
    if (!business) {
      throw new NotFoundException('Negocio no encontrado');
    }

    let taken: unknown;
    for (const id of serviceIds) {
      try {
        const service = await this.availability.lockService(manager, id);
        if (service.businessId !== business.id) {
          throw new BadRequestException('Elige canchas de un mismo negocio');
        }
        const range = await this.claimRange(manager, business, service, dto);
        this.assertFuture(range.startTime);
        if (
          dto.totalCents !== undefined &&
          dto.totalCents !== range.totalCents
        ) {
          throw new ConflictException(
            `El precio de esta hora cambió: ahora vale ${formatCents(range.totalCents)}. Revísalo y confirma otra vez`,
          );
        }
        return { business, service, range };
      } catch (error) {
        // Ocupada, o la quitaron mientras tanto: se prueba con la siguiente.
        if (
          !(error instanceof ConflictException) &&
          !(error instanceof NotFoundException)
        ) {
          throw error;
        }
        taken = error;
      }
    }
    throw taken;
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
          byBusiness: true,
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
    return this.findMoveOptions(booking, business, day);
  }

  private async findMoveOptions(
    booking: Booking,
    business: Business,
    day: string,
    serves: (service: Service) => boolean = () => true,
  ): Promise<MoveOption[]> {
    const services = await this.availability.turnsBetween(
      business,
      day,
      1,
      booking.id,
    );
    const now = new Date();

    return services
      .filter(({ service }) => serves(service))
      .flatMap(({ service, turns }) => {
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
        manager,
      );
      await this.moveLocked(manager, booking, business, dto);
      return booking;
    });
  }

  private async moveLocked(
    manager: EntityManager,
    booking: Booking,
    business: Business,
    dto: RescheduleBookingDto,
    assertAllowed: (service: Service, totalCents: number) => void = () => {},
  ): Promise<void> {
    if (
      booking.status !== BookingStatus.CONFIRMED ||
      booking.startTime <= new Date()
    ) {
      throw new ConflictException(
        'Solo se puede cambiar la hora de una reserva confirmada que no ha empezado',
      );
    }
    const service = await this.availability.lockService(manager, dto.serviceId);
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
    this.assertFuture(range.startTime);
    assertAllowed(service, range.totalCents);
    Object.assign(booking, range, { serviceId: service.id });
    await this.availability.saveBooking(manager, booking);
    await this.notificationsService.scheduleBookingRescheduled(
      booking,
      manager,
    );
  }

  /** Marca que el cliente no llegó, o quita la marca. */
  async setNoShow(
    id: string,
    userId: string,
    noShow: boolean,
  ): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      await this.businessesService.findOneManaged(
        booking.businessId,
        userId,
        manager,
      );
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

  /** Las hechas con ese celular, si lo comprobó con un código, y las viejas con cuenta. */
  async findAllByUser(userId: string): Promise<OwnBookingView[]> {
    const user = await this.dataSource.manager.findOneByOrFail(User, {
      id: userId,
    });
    const views = await this.findViews([
      { userId },
      ...(user.phone && user.phoneVerifiedAt
        ? [{ customerPhone: user.phone, byBusiness: false }]
        : []),
    ]);
    return views.map((view) => this.asOwn(view));
  }

  async findOneByLink(link: string): Promise<OwnBookingView> {
    const { id } = await this.findByLink(link);
    // Si ya venció, que no le siga pidiendo pagar mientras pasa el mantenimiento.
    await this.expirePending([{ id }]);
    const [view] = await this.findViews({ id });
    return this.asOwn(view);
  }

  /** Reserva a la que lleva un enlace privado. */
  private async findByLink(
    link: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Booking> {
    const id = bookingIdOf(link);
    return this.checkLink(
      link,
      id ? await manager.findOne(Booking, { where: { id } }) : null,
    );
  }

  async lockByLink(manager: EntityManager, link: string): Promise<Booking> {
    const { id } = await this.findByLink(link, manager);
    // El celular pudo corregirse mientras esperaba el bloqueo.
    return this.checkLink(link, await this.lockBooking(manager, id));
  }

  private checkLink(link: string, booking: Booking | null): Booking {
    if (
      !booking ||
      booking.byBusiness ||
      !isBookingLink(link, booking, this.secret)
    ) {
      throw new NotFoundException('Reserva no encontrada');
    }
    return booking;
  }

  private linkOf(booking: Pick<Booking, 'id' | 'customerPhone'>): string {
    return bookingLink(booking, this.secret);
  }

  private get secret(): string {
    return this.config.getOrThrow<string>('JWT_SECRET');
  }

  private asOwn(view: BookingView): OwnBookingView {
    // En las viejas, hechas con cuenta, el celular es de la cuenta y no de la reserva.
    const customerPhone = view.userId ? null : view.customer.phone;
    const changeUntil = this.changeUntil(view);
    const inTime = changeUntil > new Date();
    const isConfirmed = view.status === BookingStatus.CONFIRMED;
    const cancelKeptCents = isConfirmed && !inTime ? view.appPaidCents : 0;
    return {
      ...view,
      link: this.linkOf({ id: view.id, customerPhone }),
      changeUntil,
      canChange: isConfirmed && inTime,
      canCancel:
        view.status === BookingStatus.PENDING ||
        (isConfirmed && view.startTime > new Date()),
      cancelRefundCents: isConfirmed ? view.paidCents - cancelKeptCents : 0,
      cancelKeptCents,
    };
  }

  private changeUntil({ startTime }: { startTime: Date }): Date {
    return new Date(+startTime - CANCELLATION_WINDOW_HOURS * HOUR_MS);
  }

  async findAllByBusiness(
    businessId: string,
    userId: string,
    query: ListBookingsQueryDto = {},
  ): Promise<BookingView[]> {
    await this.businessesService.findOneManaged(businessId, userId);
    if (query.day) {
      return this.findViews({
        businessId,
        status: In([BookingStatus.PENDING, ...PLAYED_OR_BOOKED]),
        startTime: LessThan(atMinute(addDays(query.day, 1), 0)),
        endTime: MoreThan(atMinute(query.day, 0)),
      });
    }
    if (query.upcoming) {
      return this.findViews({
        businessId,
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        endTime: MoreThan(new Date()),
      });
    }
    return this.findViews({ businessId });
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
      this.findViews({
        businessId,
        status: In(PLAYED_OR_BOOKED),
        startTime: LessThanOrEqual(now),
        endTime: MoreThan(oldest),
      }),
      refunds.length
        ? this.findViews({ id: In(refunds.map((p) => p.bookingId)) })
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
    const bookings = await this.findViews({
      businessId,
      status: In([BookingStatus.PENDING, ...PLAYED_OR_BOOKED]),
    });
    const now = new Date();
    const customers = new Map<string, CustomerSummary>();
    for (const booking of bookings) {
      const { fullName, phone } = booking.customer;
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

  /**
   * Quien reservó cancela hasta que empiece. Con menos de 24 h el negocio se
   * queda con el anticipo; antes, se lo devuelve. Lo que haya pagado en el sitio
   * vuelve siempre: la regla solo habla del anticipo.
   */
  cancelByLink(
    link: string,
    { refundCents, keptCents }: CancelBookingDto,
  ): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockByLink(manager, link);
      this.assertCancellable(booking);
      const isConfirmed = booking.status === BookingStatus.CONFIRMED;
      if (isConfirmed && booking.startTime <= new Date()) {
        throw new ConflictException('Esta reserva ya empezó');
      }
      const inTime = this.changeUntil(booking) > new Date();
      const paid = await this.paidCents(manager, booking);
      const kept = inTime
        ? 0
        : await this.paidCents(manager, booking, PaymentProvider.WOMPI);
      // Pudo pagar, o pasar el límite de 24 h, mientras miraba la pantalla.
      if (kept !== keptCents || paid - kept !== refundCents) {
        throw new ConflictException(
          'Cambió lo que te devuelven si cancelas. Revísalo y confirma otra vez',
        );
      }

      await this.cancelLocked(
        manager,
        booking,
        CancellationReason.CUSTOMER,
        inTime,
      );
      await this.notifyOwner(manager, booking, NotificationType.CANCELLATION);
      return booking;
    });
  }

  /** Horas a las que quien reservó puede pasarse: canchas iguales, sin perder plata. */
  async getMoveOptionsByLink(link: string, day: string): Promise<MoveOption[]> {
    const booking = await this.findByLink(link);
    const { manager } = this.dataSource;
    const [business, current, paidCents] = await Promise.all([
      this.businessesService.findOnePublic(booking.businessId),
      this.findService(manager, booking),
      this.paidCents(manager, booking),
    ]);
    if (day > lastBookableDay()) return [];
    const options = await this.findMoveOptions(booking, business, day, (each) =>
      isSameKind(each, current),
    );
    const byStart = new Map<number, MoveOption>();
    for (const option of options) {
      if (option.totalCents < paidCents) continue;
      const known = byStart.get(+option.startTime);
      // Cada hora sale una vez; si su cancha está libre, se queda en ella.
      if (!known || option.serviceId === booking.serviceId) {
        byStart.set(+option.startTime, option);
      }
    }
    return [...byStart.values()].sort((a, b) => +a.startTime - +b.startTime);
  }

  /**
   * Quien reservó cambia la hora hasta 24 h antes. Después no: podría pasarla a
   * otra semana y cancelar para que le devuelvan el anticipo.
   */
  async rescheduleByLink(
    link: string,
    dto: RescheduleBookingDto,
  ): Promise<Booking> {
    this.assertWithinAdvance(new Date(dto.startTime));
    await this.expirePending([{ serviceId: dto.serviceId }]);

    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockByLink(manager, link);
      if (this.changeUntil(booking) <= new Date()) {
        throw new ConflictException(
          `Puedes cambiar la hora hasta ${CANCELLATION_WINDOW_HOURS} horas antes. Habla con el negocio`,
        );
      }
      const [business, current, paidCents] = [
        await this.businessesService.findOnePublic(booking.businessId, manager),
        await this.findService(manager, booking),
        await this.paidCents(manager, booking),
      ];
      await this.moveLocked(
        manager,
        booking,
        business,
        dto,
        (service, totalCents) => {
          if (!isSameKind(service, current) || totalCents < paidCents) {
            throw new ConflictException(
              'No puedes pasar tu reserva a esa hora',
            );
          }
        },
      );
      await this.notifyOwner(manager, booking, NotificationType.RESCHEDULED);
      return booking;
    });
  }

  /** Corrige el celular y reenvía la confirmación. El enlace anterior deja de servir. */
  correctPhone(
    link: string,
    { customerPhone }: CorrectPhoneDto,
  ): Promise<{ link: string }> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockByLink(manager, link);
      if (booking.status !== BookingStatus.CONFIRMED || booking.userId) {
        throw new ConflictException(
          'Ya no se puede cambiar el celular de esta reserva',
        );
      }
      if (booking.customerPhone !== customerPhone) {
        booking.customerPhone = customerPhone;
        await manager.save(booking);
        await this.notificationsService.notifyCustomer(
          booking,
          NotificationType.CONFIRMATION,
          manager,
        );
      }
      return { link: this.linkOf(booking) };
    });
  }

  private async paidCents(
    manager: EntityManager,
    booking: Booking,
    provider?: PaymentProvider,
  ): Promise<number> {
    const paid = await manager.sum(Payment, 'amountCents', {
      bookingId: booking.id,
      status: PaymentStatus.APPROVED,
      ...(provider && { provider }),
    });
    return paid ?? 0;
  }

  private findService(
    manager: EntityManager,
    booking: Booking,
  ): Promise<Service> {
    return manager.findOneOrFail(Service, {
      where: { id: booking.serviceId },
      withDeleted: true,
    });
  }

  private async notifyOwner(
    manager: EntityManager,
    booking: Booking,
    type: NotificationType,
  ): Promise<void> {
    const { ownerId } = await manager.findOneOrFail(Business, {
      where: { id: booking.businessId },
      withDeleted: true,
    });
    await this.notificationsService.notifyOwner(
      ownerId,
      booking,
      type,
      manager,
    );
  }

  /**
   * El negocio puede cancelar hasta que empiece el partido (lluvia,
   * mantenimiento). Lo que apartó a mano lo puede soltar también después, por
   * si se equivocó de turno.
   */
  cancelByBusiness(id: string, userId: string): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      await this.businessesService.findOneManaged(
        booking.businessId,
        userId,
        manager,
      );
      this.assertCancellable(booking);
      if (!booking.byBusiness && booking.startTime <= new Date()) {
        throw new BadRequestException(
          'No se puede cancelar una reserva que ya empezó',
        );
      }

      await this.cancelLocked(manager, booking, CancellationReason.BUSINESS);
      if (!booking.byBusiness) {
        await this.notificationsService.notifyCustomer(
          booking,
          NotificationType.CANCELLATION,
          manager,
        );
      }
      return booking;
    });
  }

  /**
   * Cancela una reserva ya bloqueada: suelta la hora, anula avisos y marca la
   * devolución de lo pagado, sin el anticipo si el negocio se queda con él.
   */
  async cancelLocked(
    manager: EntityManager,
    booking: Booking,
    reason: CancellationReason,
    refundsDeposit = true,
  ): Promise<void> {
    booking.status = BookingStatus.CANCELLED;
    booking.cancelledAt = new Date();
    booking.cancellationReason = reason;
    await manager.save(booking);
    await manager.update(
      Payment,
      {
        bookingId: booking.id,
        status: PaymentStatus.APPROVED,
        // Un cobro borrado por error no se devuelve.
        deletedAt: IsNull(),
        ...(!refundsDeposit && { provider: Not(PaymentProvider.WOMPI) }),
      },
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
    // Si el negocio cerró o lo suspendieron, el pago tardío se devuelve.
    const isOpen = await manager.exists(Business, {
      where: { id: booking.businessId, status: BusinessStatus.ACTIVE },
    });
    if (
      !service ||
      !isOpen ||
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

  /** Si el servidor estuvo apagado, se pone al día antes de atender. */
  onApplicationBootstrap(): Promise<void> {
    return this.runMaintenance();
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

  private assertWithinAdvance(startTime: Date): void {
    if (dayOf(startTime) > lastBookableDay()) {
      throw new BadRequestException(
        `Puedes reservar hasta con ${MAX_ADVANCE_DAYS} días de anticipación`,
      );
    }
  }

  private assertFuture(startTime: Date): void {
    if (startTime <= new Date()) {
      throw new ConflictException('Esta hora ya pasó');
    }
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
    where: FindOptionsWhere<Booking> | FindOptionsWhere<Booking>[],
  ): Promise<BookingView[]> {
    const bookings = await this.bookingsRepository.find({
      where,
      relations: { service: true, business: true, user: true },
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
      const appPaidCents = own
        .filter(
          (p) =>
            p.status === PaymentStatus.APPROVED &&
            p.provider === PaymentProvider.WOMPI,
        )
        .reduce((total, p) => total + p.amountCents, 0);
      const refundCents = sum(PaymentStatus.REFUND_PENDING);
      const owes = PLAYED_OR_BOOKED.includes(b.status) && !b.noShowAt;

      return {
        id: b.id,
        userId: b.userId,
        byBusiness: b.byBusiness,
        businessId: b.businessId,
        serviceId: b.serviceId,
        status: b.status,
        cancellationReason: b.cancellationReason,
        totalCents: b.totalCents,
        depositCents: b.depositCents,
        paidCents,
        appPaidCents,
        balanceCents: owes ? Math.max(0, b.totalCents - paidCents) : 0,
        creditCents: owes ? Math.max(0, paidCents - b.totalCents) : 0,
        refundCents,
        refundedCents: sum(PaymentStatus.REFUNDED),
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
        serviceKind: b.service.kind,
        businessName: b.business.name,
        businessCity: b.business.city,
        businessAddress: b.business.address,
        businessPhone: b.business.phone,
        paymentStatus: refundCents
          ? PaymentStatus.REFUND_PENDING
          : (own.at(-1)?.status ?? null),
        customer: {
          fullName: b.user?.fullName ?? b.customerName ?? 'Sin nombre',
          email: b.user?.email ?? null,
          phone: b.user?.phone ?? b.customerPhone,
        },
      };
    });
  }
}
