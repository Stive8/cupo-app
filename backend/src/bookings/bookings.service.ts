import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  And,
  DataSource,
  EntityManager,
  FindOptionsWhere,
  In,
  IsNull,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  MoreThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import {
  AvailabilityService,
  BUSY,
  doesService,
  resourceOf,
} from '../agenda/availability.service';
import { quote, quoteAppointment } from '../agenda/turns';
import { EmailCode } from '../auth/entities/email-code.entity';
import { PhoneCode } from '../auth/entities/phone-code.entity';
import {
  OneTimeCodesService,
  WRONG_CODE,
} from '../auth/one-time-codes.service';
import {
  CANCELLATION_WINDOW_HOURS,
  LAPSED_DAYS,
  MAX_ADVANCE_DAYS,
  MAX_PENDING_BOOKINGS,
  MAX_UNPAID_BOOKINGS,
  DIRECT_HOLD_HOURS,
  PENDING_HOLD_MINUTES,
} from '../common/constants';
import {
  Business,
  BusinessStatus,
} from '../businesses/entities/business.entity';
import { StaffMember } from '../businesses/entities/staff-member.entity';
import { workdayOf, workdayRange } from '../businesses/schedule';
import { rulesOf } from '../businesses/verticals';
import { codeChannel } from '../common/code-channel';
import { lockContact } from '../common/lock-contact';
import { dayOf, lastBookableDay, MINUTE_MS, Range } from '../common/time';
import { formatCents } from '../common/money';
import {
  DEPOSIT_PROVIDERS,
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
  Actor,
  BookingEventsService,
  CUSTOMER,
  fromBusiness,
  SYSTEM,
} from './booking-events.service';
import {
  BookingEventType,
  BookingPlace,
} from './entities/booking-event.entity';
import {
  Booking,
  BookingSource,
  BookingStatus,
  CancellationReason,
} from './entities/booking.entity';
import {
  BookingEventView,
  BookingView,
  BusinessHistory,
  BusinessTasks,
  CustomerSummary,
  LapsedCustomer,
  MoveOption,
  OwnBookingView,
  RepeatResult,
} from './dto/booking-view.dto';
import {
  CancelBookingDto,
  CorrectEmailDto,
  CorrectPhoneDto,
  CreateBookingDto,
  CreateManualBookingDto,
  ListBookingsQueryDto,
  RescheduleBookingDto,
} from './dto/create-booking.dto';

const HOUR_MS = 60 * MINUTE_MS;
const WEEK_MS = 7 * 24 * HOUR_MS;
/** Un cobro olvidado deja de recordarse después de estos días. */
const COLLECT_REMINDER_DAYS = 7;
const SOURCES_DAYS = 30;
const PLAYED_OR_BOOKED = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];

/** Lo que se aparta: qué, con quién, a qué hora y por cuánto. */
interface Claim {
  service: Service;
  staffMember: StaffMember | null;
  range: Range & { totalCents: number };
}

const startsWithin = ({ startTime, endTime }: Range) =>
  And(MoreThanOrEqual(startTime), LessThan(endTime));

/** Las de una misma persona: coincide el celular o el correo. */
const sameCustomer = (
  customerPhone: string,
  customerEmail: string | null,
): FindOptionsWhere<Booking>[] => [
  { customerPhone },
  ...(customerEmail ? [{ customerEmail }] : []),
];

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
    private readonly codes: OneTimeCodesService,
    private readonly events: BookingEventsService,
  ) {}

  /**
   * Reserva desde la app, sin cuenta. Entre las canchas que le sirven, o entre
   * quienes hacen el servicio, asigna una libre, y devuelve el código de su
   * enlace privado. Si el negocio no pide anticipo queda en firme de una vez,
   * con el código que comprueba el correo o el celular.
   */
  async create(dto: CreateBookingDto): Promise<Booking & { link: string }> {
    this.assertWithinAdvance(new Date(dto.startTime));
    const serviceIds = [...new Set(dto.serviceIds)].sort();
    const { customerPhone, customerEmail = null } = dto;
    // No depender del cron: una reserva vencida no debe frenar a otro cliente.
    await this.expirePending([
      ...(await this.sameBusiness(serviceIds)),
      ...sameCustomer(customerPhone, customerEmail).map((customer) => ({
        ...customer,
        byBusiness: false,
      })),
    ]);

    const booking = await this.dataSource.transaction(async (manager) => {
      // Poner en fila las reservas de una persona hace exacto el límite.
      await lockContact(manager, customerPhone);
      if (customerEmail) await lockContact(manager, customerEmail);
      const pending = await manager.count(Booking, {
        where: sameCustomer(customerPhone, customerEmail).map((customer) => ({
          ...customer,
          status: BookingStatus.PENDING,
          // Si el negocio nunca respondió por una que ya pasó, no lo frena.
          endTime: MoreThan(new Date()),
        })),
      });
      if (pending >= MAX_PENDING_BOOKINGS) {
        throw new ConflictException(
          `Ya tienes ${pending} reservas sin pagar o por confirmar. Paga una, espera a que venza o a que el negocio la confirme`,
        );
      }

      const { business, service, staffMember, range } = await this.claimAny(
        manager,
        serviceIds,
        dto,
      );
      const depositCents = this.calculateDeposit(
        range.totalCents,
        await this.businessesService.findDeposit(business, manager),
      );
      const isFirm = depositCents === 0;
      const isDirect =
        !isFirm &&
        (await this.businessesService.findDirectPayment(
          business.id,
          manager,
        )) !== null;
      if (isFirm) {
        await this.assertFewUnpaid(
          manager,
          business.id,
          sameCustomer(customerPhone, customerEmail),
        );
        const byEmail = codeChannel(this.config) === 'email';
        if (byEmail && !customerEmail) {
          throw new BadRequestException(
            'Escribe tu correo: ahí te llega el código para confirmar',
          );
        }
        if (!dto.code) {
          throw new BadRequestException(
            'Este negocio no pide anticipo: confirma con el código que te enviamos',
          );
        }
        // Devolver en vez de lanzar deja guardado el intento fallido; si la hora
        // ya no está libre, en cambio, todo se deshace y el código sigue sirviendo.
        const isRight = byEmail
          ? await this.codes.use(manager, EmailCode, customerEmail!, dto.code)
          : await this.codes.use(manager, PhoneCode, customerPhone, dto.code);
        if (!isRight) return null;
      }

      const saved = await this.availability.saveBooking(
        manager,
        manager.create(Booking, {
          ...range,
          userId: null,
          source: dto.source ?? BookingSource.LINK,
          customerName: dto.customerName,
          customerPhone,
          customerEmail,
          businessId: business.id,
          serviceId: service.id,
          staffMemberId: staffMember?.id ?? null,
          status: isFirm ? BookingStatus.CONFIRMED : BookingStatus.PENDING,
          depositCents,
          expiresAt: isFirm ? null : this.holdUntil(range, isDirect),
          notes: dto.notes || null,
        }),
      );
      await this.events.record(
        manager,
        saved.id,
        BookingEventType.CREATED,
        CUSTOMER,
      );
      if (isDirect) {
        // El negocio decide si le llegó: queda por responder desde ya.
        await manager.save(
          manager.create(Payment, {
            bookingId: saved.id,
            provider: PaymentProvider.DIRECT,
            reference: randomUUID(),
            providerReference: null,
            amountCents: depositCents,
            currency: service.currency,
            status: PaymentStatus.PENDING,
          }),
        );
        await this.notificationsService.notifyOwner(
          business.ownerId,
          saved,
          NotificationType.PAYMENT_REPORTED,
          manager,
        );
      }
      if (isFirm) {
        await this.notificationsService.scheduleBookingConfirmed(
          saved,
          business.ownerId,
          manager,
        );
      }
      return saved;
    });
    if (!booking) {
      throw new UnauthorizedException(WRONG_CODE);
    }
    return Object.assign(booking, { link: this.linkOf(booking) });
  }

  /** Reservas del negocio al que pertenecen esos servicios. */
  private async sameBusiness(
    serviceIds: string[],
  ): Promise<FindOptionsWhere<Booking>[]> {
    const services = await this.dataSource.manager.find(Service, {
      where: { id: In(serviceIds) },
      select: { id: true, businessId: true },
    });
    return services.length
      ? [{ businessId: In(services.map((service) => service.businessId)) }]
      : [];
  }

  /** Sin anticipo de por medio, una sola persona podría llenar la agenda. */
  private async assertFewUnpaid(
    manager: EntityManager,
    businessId: string,
    customers: FindOptionsWhere<Booking>[],
  ): Promise<void> {
    const unpaid = await manager.count(Booking, {
      where: customers.map((customer) => ({
        ...customer,
        businessId,
        byBusiness: false,
        depositCents: 0,
        status: BookingStatus.CONFIRMED,
        startTime: MoreThan(new Date()),
      })),
    });
    if (unpaid >= MAX_UNPAID_BOOKINGS) {
      throw new ConflictException(
        `Ya tienes ${unpaid} reservas en este negocio. Cancela una o escríbele al negocio`,
      );
    }
  }

  /** Aparta la primera cancha libre; las bloquea siempre en el mismo orden. */
  private async claimAny(
    manager: EntityManager,
    serviceIds: string[],
    dto: {
      startTime: string;
      turns?: number;
      totalCents?: number;
      staffMemberId?: string;
    },
  ): Promise<Claim & { business: Business }> {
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

    const assertBookable = (range: Claim['range']) => {
      this.assertFuture(range.startTime);
      if (dto.totalCents !== undefined && dto.totalCents !== range.totalCents) {
        throw new ConflictException(
          `El precio de esta hora cambió: ahora vale ${formatCents(range.totalCents)}. Revísalo y confirma otra vez`,
        );
      }
    };

    if (rulesOf(business).hasStaff) {
      const claim = await this.claimStaff(manager, business, {
        ...dto,
        serviceId: serviceIds[0],
      });
      assertBookable(claim.range);
      return { business, ...claim };
    }

    let taken: unknown;
    for (const id of serviceIds) {
      try {
        const service = await this.availability.lockService(manager, id);
        if (service.businessId !== business.id) {
          throw new BadRequestException('Elige canchas de un mismo negocio');
        }
        const range = await this.claimRange(manager, business, service, dto);
        assertBookable(range);
        return { business, service, staffMember: null, range };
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

  /**
   * Aparta una cita con alguien que haga el servicio. Si no se dice con quién,
   * se la queda, de los que están libres, quien menos citas tenga ese día.
   */
  private async claimStaff(
    manager: EntityManager,
    business: Business,
    dto: { serviceId: string; staffMemberId?: string; startTime: string },
    exceptBookingId?: string,
  ): Promise<Claim & { staffMember: StaffMember }> {
    const service = await this.availability.lockStaffService(
      manager,
      business.id,
      dto.serviceId,
    );
    const staff = (
      await this.availability.lockStaff(manager, business.id, dto.staffMemberId)
    ).filter((member) => doesService(member, service.id));
    if (staff.length === 0) {
      throw new ConflictException('Esa persona ya no hace este servicio');
    }

    const startTime = new Date(dto.startTime);
    const options = staff.flatMap((staffMember) => {
      const range = quoteAppointment(business, service, staffMember, startTime);
      return range ? [{ service, staffMember, range }] : [];
    });
    if (options.length === 0) {
      throw new BadRequestException(
        'Esa hora no está en el horario del negocio',
      );
    }

    const sameDay = startsWithin(
      workdayRange(business, workdayOf(business, startTime)),
    );
    let best: ((typeof options)[number] & { load: number }) | null = null;
    for (const option of options) {
      const staffMemberId = option.staffMember.id;
      const isFree =
        option.range.endTime > new Date() &&
        (await this.availability.isFree(
          manager,
          { staffMemberId },
          option.range,
          exceptBookingId,
        ));
      if (!isFree) continue;
      const load = await manager.count(Booking, {
        where: {
          staffMemberId,
          status: In(BUSY),
          startTime: sameDay,
        },
      });
      if (!best || load < best.load) best = { ...option, load };
    }
    if (!best) {
      throw new ConflictException('Esta hora ya no está disponible');
    }
    const { staffMember, range } = best;
    return { service, staffMember, range };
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
    const { hasStaff } = rulesOf(business);
    if (hasStaff && !dto.staffMemberId) {
      throw new BadRequestException('Elige con quién es la cita');
    }
    await this.expirePending([{ businessId }]);

    return this.dataSource.transaction(async (manager) => {
      const { service, staffMember, range } = hasStaff
        ? await this.claimStaff(manager, business, dto)
        : await this.claimService(manager, business, dto);
      const booking = await this.availability.saveBooking(
        manager,
        manager.create(Booking, {
          ...range,
          userId: null,
          byBusiness: true,
          source: BookingSource.BUSINESS,
          customerName: dto.customerName,
          customerPhone: dto.customerPhone ?? null,
          businessId,
          serviceId: service.id,
          staffMemberId: staffMember?.id ?? null,
          status: BookingStatus.CONFIRMED,
          depositCents: 0,
          notes: dto.notes || null,
        }),
      );
      await this.events.record(
        manager,
        booking.id,
        BookingEventType.CREATED,
        fromBusiness(userId),
      );
      await this.notificationsService.scheduleReminders(booking, manager);
      return booking;
    });
  }

  /**
   * Hora fija: aparta lo mismo cada semana. Quedan como reservas sueltas, así que
   * cobrar, mover o cancelar una no toca las demás, y siguen aunque el Premium
   * venza. Cada semana va en su transacción: la que no se pueda se salta.
   */
  async repeat(
    id: string,
    userId: string,
    weeks: number,
  ): Promise<RepeatResult> {
    const { businessId } = await this.findById(id);
    const business = await this.businessesService.findOneManaged(
      businessId,
      userId,
    );
    await this.businessesService.assertPremium(businessId);
    await this.expirePending([{ businessId }]);

    // Marcarla primero: dos toques a la vez comparten la misma serie.
    const base = await this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      if (!PLAYED_OR_BOOKED.includes(booking.status)) {
        throw new ConflictException('Esta reserva no está en firme');
      }
      booking.seriesId ??= randomUUID();
      return manager.save(booking);
    });
    // Por semana y no por hora: la que se movió de día también cuenta.
    const taken = new Set(
      (
        await this.bookingsRepository.find({
          where: { seriesId: base.seriesId!, status: In(PLAYED_OR_BOOKED) },
          select: { id: true, startTime: true },
        })
      ).map(({ startTime }) =>
        Math.round((+startTime - +base.startTime) / WEEK_MS),
      ),
    );

    const now = Date.now();
    const passed = Math.max(0, Math.floor((now - +base.startTime) / WEEK_MS));
    const result: RepeatResult = { booked: [], skipped: [] };
    let problem: Error | null = null;
    for (let week = passed + 1; week <= passed + weeks; week++) {
      if (taken.has(week)) continue;
      // Colombia no cambia de hora: una semana siempre dura lo mismo.
      const startTime = new Date(+base.startTime + week * WEEK_MS);
      try {
        await this.dataSource.transaction((manager) =>
          this.bookAgain(manager, business, base, startTime, userId),
        );
        result.booked.push(startTime);
      } catch (error) {
        if (
          !(error instanceof ConflictException) &&
          !(error instanceof BadRequestException)
        ) {
          throw error;
        }
        problem = error;
        result.skipped.push(startTime);
      }
    }
    if (result.booked.length === 0) {
      const isAlone =
        (await this.bookingsRepository.countBy({
          seriesId: base.seriesId!,
        })) === 1;
      // Sin otras semanas, no es una hora fija.
      if (isAlone) await this.bookingsRepository.update(id, { seriesId: null });
      throw new ConflictException(
        problem
          ? `No se pudo apartar ninguna semana. ${problem.message}`
          : 'Esas semanas ya están apartadas',
      );
    }
    return result;
  }

  private async bookAgain(
    manager: EntityManager,
    business: Business,
    base: Booking,
    startTime: Date,
    userId: string,
  ): Promise<void> {
    const place = {
      serviceId: base.serviceId,
      startTime: startTime.toISOString(),
    };
    const { range } = base.staffMemberId
      ? await this.claimStaff(manager, business, {
          ...place,
          staffMemberId: base.staffMemberId,
        })
      : await this.claimService(manager, business, {
          ...place,
          turns: await this.turnsToRepeat(manager, base),
        });
    const user = base.userId
      ? await manager.findOne(User, { where: { id: base.userId } })
      : null;
    const booking = await this.availability.saveBooking(
      manager,
      manager.create(Booking, {
        ...range,
        userId: null,
        byBusiness: true,
        source: BookingSource.BUSINESS,
        customerName: user?.fullName ?? base.customerName,
        customerPhone: user?.phone ?? base.customerPhone,
        businessId: base.businessId,
        serviceId: base.serviceId,
        staffMemberId: base.staffMemberId,
        seriesId: base.seriesId,
        status: BookingStatus.CONFIRMED,
        depositCents: 0,
        notes: base.notes,
      }),
    );
    await this.events.record(
      manager,
      booking.id,
      BookingEventType.CREATED,
      fromBusiness(userId),
    );
    await this.notificationsService.scheduleReminders(booking, manager);
  }

  private async turnsToRepeat(
    manager: EntityManager,
    base: Booking,
  ): Promise<number> {
    const service = await this.availability.lockService(
      manager,
      base.serviceId,
    );
    const turns = this.turnsIn(base, service);
    if (!turns) {
      throw new ConflictException(
        'Cambió la duración de los turnos. Aparta la hora de nuevo y repítela',
      );
    }
    return turns;
  }

  /** Suelta la hora fija desde esta reserva. No pide Premium: es para deshacer. */
  async cancelFollowing(
    id: string,
    userId: string,
  ): Promise<{ cancelled: number }> {
    const base = await this.findById(id);
    await this.businessesService.findOneManaged(base.businessId, userId);
    if (!base.seriesId) {
      throw new BadRequestException('Esta reserva no es de una hora fija');
    }
    const following = await this.bookingsRepository.find({
      where: {
        seriesId: base.seriesId,
        status: BookingStatus.CONFIRMED,
        startTime: MoreThanOrEqual(base.startTime),
      },
      select: { id: true, startTime: true },
      order: { startTime: 'ASC' },
    });
    let cancelled = 0;
    for (const booking of following) {
      // La primera es la que tocó: si no se puede cancelar, se le dice por qué.
      if (booking.id !== id && booking.startTime <= new Date()) continue;
      await this.cancelByBusiness(booking.id, userId);
      cancelled += 1;
    }
    return { cancelled };
  }

  private async claimService(
    manager: EntityManager,
    business: Business,
    dto: { serviceId: string; startTime: string; turns?: number },
    exceptBookingId?: string,
  ): Promise<Claim> {
    const service = await this.availability.lockService(manager, dto.serviceId);
    if (service.businessId !== business.id) {
      throw new NotFoundException('Cancha no encontrada');
    }
    const range = await this.claimRange(
      manager,
      business,
      service,
      dto,
      exceptBookingId,
    );
    return { service, staffMember: null, range };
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
    const { hasStaff } = rulesOf(business);
    const services = await this.availability.turnsBetween(business, day, 1, {
      exceptBookingId: booking.id,
      // Una cita se mueve sin cambiar de servicio.
      ...(hasStaff && { serviceId: booking.serviceId }),
    });
    const now = new Date();
    if (hasStaff) {
      return services.flatMap(({ service, staffMember, turns }) =>
        turns
          .filter((turn) => turn.startTime > now)
          .filter(
            (turn) =>
              staffMember!.id !== booking.staffMemberId ||
              +turn.startTime !== +booking.startTime,
          )
          .map(({ startTime, endTime, priceCents }) => ({
            serviceId: service.id,
            serviceName: service.name,
            staffMemberId: staffMember!.id,
            staffName: staffMember!.name,
            startTime,
            endTime,
            totalCents: priceCents,
          })),
      );
    }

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
            staffMemberId: null,
            staffName: null,
          }))
          .filter(
            (option) =>
              option.serviceId !== booking.serviceId ||
              option.startTime.getTime() !== booking.startTime.getTime(),
          );
      });
  }

  /** Pasa una reserva a otra hora, cancha o persona, y le pone el precio de esa hora. */
  async reschedule(
    id: string,
    userId: string,
    dto: RescheduleBookingDto,
  ): Promise<Booking> {
    await this.expirePending(await this.sameBusiness([dto.serviceId]));

    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockBooking(manager, id);
      const business = await this.businessesService.findOneManaged(
        booking.businessId,
        userId,
        manager,
      );
      await this.moveLocked(
        manager,
        booking,
        business,
        dto,
        fromBusiness(userId),
      );
      return booking;
    });
  }

  private async moveLocked(
    manager: EntityManager,
    booking: Booking,
    business: Business,
    dto: RescheduleBookingDto,
    by: Actor,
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
    const { service, staffMember, range } = booking.staffMemberId
      ? await this.moveStaff(manager, booking, business, dto)
      : await this.moveService(manager, booking, business, dto);
    this.assertFuture(range.startTime);
    assertAllowed(service, range.totalCents);
    const from = await this.placeOf(manager, booking);
    Object.assign(booking, range, {
      serviceId: service.id,
      staffMemberId: staffMember?.id ?? null,
    });
    await this.availability.saveBooking(manager, booking);
    await this.events.record(manager, booking.id, BookingEventType.MOVED, by, {
      from,
      to: await this.placeOf(manager, booking),
    });
    await this.notificationsService.scheduleBookingRescheduled(
      booking,
      manager,
    );
  }

  /** Cómo se llamaban la cancha y quien atiende, por si después cambian de nombre. */
  private async placeOf(
    manager: EntityManager,
    booking: Booking,
  ): Promise<BookingPlace> {
    const service = await this.findService(manager, booking);
    const staffMember = booking.staffMemberId
      ? await manager.findOneOrFail(StaffMember, {
          where: { id: booking.staffMemberId },
          withDeleted: true,
        })
      : null;
    return {
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
      serviceName: service.name,
      staffName: staffMember?.name ?? null,
      totalCents: booking.totalCents,
    };
  }

  private async moveService(
    manager: EntityManager,
    booking: Booking,
    business: Business,
    { serviceId, startTime }: RescheduleBookingDto,
  ): Promise<Claim> {
    const service = await this.availability.lockService(manager, serviceId);
    return this.claimService(
      manager,
      business,
      { serviceId, startTime, turns: this.turnsIn(booking, service) },
      booking.id,
    );
  }

  private async moveStaff(
    manager: EntityManager,
    booking: Booking,
    business: Business,
    dto: RescheduleBookingDto,
  ): Promise<Claim> {
    if (dto.serviceId !== booking.serviceId) {
      throw new BadRequestException(
        'Una cita se mueve sin cambiar de servicio',
      );
    }
    const claim = await this.claimStaff(
      manager,
      business,
      { ...dto, staffMemberId: dto.staffMemberId ?? booking.staffMemberId! },
      booking.id,
    );
    // Si solo cambia quien atiende, el precio que ya sabía el cliente no se toca.
    return +claim.range.startTime === +booking.startTime
      ? { ...claim, range: { ...claim.range, totalCents: booking.totalCents } }
      : claim;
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
          'Solo se puede marcar cuando la reserva ya empezó',
        );
      }
      if (noShow === (booking.noShowAt !== null)) return booking;
      booking.noShowAt = noShow ? new Date() : null;
      await manager.save(booking);
      await this.events.record(
        manager,
        id,
        noShow ? BookingEventType.NO_SHOW : BookingEventType.NO_SHOW_UNDONE,
        fromBusiness(userId),
      );
      return booking;
    });
  }

  /** Quién hizo qué con una reserva, en orden. */
  async getHistory(id: string, userId: string): Promise<BookingEventView[]> {
    const booking = await this.findById(id);
    await this.businessesService.findOneManaged(booking.businessId, userId);
    return this.events.findAll(booking);
  }

  /** Solo para el dueño: cuenta lo que hizo cada persona de su equipo. */
  async getBusinessHistory(
    businessId: string,
    ownerId: string,
  ): Promise<BusinessHistory> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    const since = new Date(Date.now() - SOURCES_DAYS * 24 * HOUR_MS);
    const count = (source: BookingSource) =>
      this.bookingsRepository.countBy({
        businessId,
        source,
        status: In(PLAYED_OR_BOOKED),
        createdAt: MoreThan(since),
      });
    const [events, marketplace, link, business] = await Promise.all([
      this.events.findRecent(businessId),
      count(BookingSource.MARKETPLACE),
      count(BookingSource.LINK),
      count(BookingSource.BUSINESS),
    ]);
    return { events, sources: { marketplace, link, business } };
  }

  async findById(id: string): Promise<Booking> {
    const booking = await this.bookingsRepository.findOne({ where: { id } });
    if (!booking) {
      throw new NotFoundException('Reserva no encontrada');
    }
    return booking;
  }

  /** Las hechas con el celular o el correo que comprobó con un código, y las viejas con cuenta. */
  async findAllByUser(userId: string): Promise<OwnBookingView[]> {
    const user = await this.dataSource.manager.findOneByOrFail(User, {
      id: userId,
    });
    const views = await this.findViews([
      { userId },
      ...(user.phone && user.phoneVerifiedAt
        ? [{ customerPhone: user.phone, byBusiness: false }]
        : []),
      ...(user.bookingEmail
        ? [{ customerEmail: user.bookingEmail, byBusiness: false }]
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
    // El celular o el correo pudo corregirse mientras esperaba el bloqueo.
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

  private linkOf(
    booking: Pick<Booking, 'id' | 'customerPhone' | 'customerEmail'>,
  ): string {
    return bookingLink(booking, this.secret);
  }

  private get secret(): string {
    return this.config.getOrThrow<string>('JWT_SECRET');
  }

  private asOwn(view: BookingView): OwnBookingView {
    // En las viejas, hechas con cuenta, los datos son de la cuenta y no de la reserva.
    const { phone, email } = view.userId
      ? { phone: null, email: null }
      : view.customer;
    const changeUntil = this.changeUntil(view);
    const inTime = changeUntil > new Date();
    const isConfirmed = view.status === BookingStatus.CONFIRMED;
    const cancelKeptCents = isConfirmed && !inTime ? view.depositPaidCents : 0;
    return {
      ...view,
      link: this.linkOf({
        id: view.id,
        customerPhone: phone,
        customerEmail: email,
      }),
      changeUntil,
      canChange: isConfirmed && inTime,
      canCancel:
        view.status === BookingStatus.PENDING ||
        (isConfirmed && view.startTime > new Date()),
      canCorrectPhone: this.canCorrectPhone(view),
      canCorrectEmail: email !== null && this.canCorrectEmail(view),
      cancelRefundCents: isConfirmed ? view.paidCents - cancelKeptCents : 0,
      cancelKeptCents,
    };
  }

  /**
   * El límite cuida el anticipo: si el negocio no pidió, se cambia o se cancela
   * hasta que empiece.
   */
  private changeUntil({
    startTime,
    depositCents,
  }: Pick<Booking, 'startTime' | 'depositCents'>): Date {
    if (depositCents === 0) return startTime;
    return new Date(+startTime - CANCELLATION_WINDOW_HOURS * HOUR_MS);
  }

  async findAllByBusiness(
    businessId: string,
    userId: string,
    query: ListBookingsQueryDto = {},
  ): Promise<BookingView[]> {
    const business = await this.businessesService.findOneManaged(
      businessId,
      userId,
    );
    if (query.day) {
      return this.findViews({
        businessId,
        status: In([BookingStatus.PENDING, ...PLAYED_OR_BOOKED]),
        startTime: startsWithin(workdayRange(business, query.day)),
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
    const reported = await this.dataSource.manager.find(Payment, {
      where: {
        provider: PaymentProvider.DIRECT,
        status: PaymentStatus.PENDING,
        booking: { businessId },
      },
      select: { id: true, bookingId: true },
    });
    const [confirm, started, refund] = await Promise.all([
      reported.length
        ? this.findViews({ id: In(reported.map((p) => p.bookingId)) })
        : [],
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
    return {
      confirm,
      collect: started.filter((b) => b.balanceCents > 0),
      refund,
    };
  }

  /** Los clientes salen de las reservas; el celular identifica a cada uno. */
  async getCustomers(
    businessId: string,
    userId: string,
  ): Promise<CustomerSummary[]> {
    await this.businessesService.findOneManaged(businessId, userId);
    const now = new Date();
    const bookings = await this.findVisits(businessId, now);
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

  /** Las que están en firme y las que faltan por pagar, si no han pasado sin confirmarse. */
  private findVisits(businessId: string, now: Date): Promise<BookingView[]> {
    return this.findViews([
      { businessId, status: In(PLAYED_OR_BOOKED) },
      { businessId, status: BookingStatus.PENDING, endTime: MoreThan(now) },
    ]);
  }

  /** Vinieron varias veces, no han vuelto en un mes y no tienen nada apartado. */
  async getLapsed(
    businessId: string,
    userId: string,
  ): Promise<LapsedCustomer[]> {
    await this.businessesService.findOneManaged(businessId, userId);
    await this.businessesService.assertPremium(businessId);
    const now = new Date();
    const bookings = await this.findVisits(businessId, now);
    const since = new Date(+now - LAPSED_DAYS * 24 * HOUR_MS);
    const customers = new Map<string, LapsedCustomer>();
    const coming = new Set<string>();
    for (const booking of bookings) {
      const { fullName, phone } = booking.customer;
      if (!phone) continue;
      if (booking.endTime > now) coming.add(phone);
      else if (!booking.noShow) {
        customers.set(phone, {
          key: phone,
          fullName,
          phone,
          visits: (customers.get(phone)?.visits ?? 0) + 1,
          last: booking.startTime,
          serviceName: booking.serviceName,
        });
      }
    }
    return [...customers.values()]
      .filter(
        ({ phone, visits, last }) =>
          visits >= 2 && last < since && !coming.has(phone),
      )
      .sort((a, b) => +b.last - +a.last);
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
      const kept = inTime ? 0 : await this.paidCents(manager, booking, true);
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
        CUSTOMER,
        inTime,
      );
      // La soltó sin pagar: el negocio ya no tiene nada que responder.
      await manager.update(
        Payment,
        {
          bookingId: booking.id,
          provider: PaymentProvider.DIRECT,
          status: PaymentStatus.PENDING,
        },
        { status: PaymentStatus.REJECTED },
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
    const options = (
      await this.findMoveOptions(booking, business, day, (each) =>
        isSameKind(each, current),
      )
    ).filter((option) => option.staffMemberId === booking.staffMemberId);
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
   * Quien reservó cambia la hora hasta 24 h antes, con la misma persona. Después
   * no: podría pasarla a otra semana y cancelar para que le devuelvan el anticipo.
   */
  async rescheduleByLink(
    link: string,
    dto: RescheduleBookingDto,
  ): Promise<Booking> {
    this.assertWithinAdvance(new Date(dto.startTime));
    await this.expirePending(await this.sameBusiness([dto.serviceId]));

    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockByLink(manager, link);
      if (this.changeUntil(booking) <= new Date()) {
        throw new ConflictException(
          booking.depositCents === 0
            ? 'Esta reserva ya empezó'
            : `Puedes cambiar la hora hasta ${CANCELLATION_WINDOW_HOURS} horas antes. Habla con el negocio`,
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
        { ...dto, staffMemberId: undefined },
        CUSTOMER,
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

  /**
   * Corrige el celular y reenvía la confirmación. El enlace anterior deja de servir.
   * Sin anticipo no se puede: ese celular ya se comprobó con un código, y cambiarlo
   * dejaría apartar sin límite con números que nadie comprobó.
   */
  correctPhone(
    link: string,
    { customerPhone }: CorrectPhoneDto,
  ): Promise<{ link: string }> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockByLink(manager, link);
      if (!this.canCorrectPhone(booking)) {
        throw new ConflictException(
          'Ya no se puede cambiar el celular de esta reserva',
        );
      }
      if (booking.customerPhone !== customerPhone) {
        booking.customerPhone = customerPhone;
        await manager.save(booking);
        await this.events.record(
          manager,
          booking.id,
          BookingEventType.PHONE_CORRECTED,
          CUSTOMER,
        );
        await this.notificationsService.notifyCustomer(
          booking,
          NotificationType.CONFIRMATION,
          manager,
        );
      }
      return { link: this.linkOf(booking) };
    });
  }

  /**
   * Corrige el correo, también mientras el negocio confirma el pago. Sin anticipo no
   * se puede: ese correo ya se comprobó con un código.
   */
  correctEmail(
    link: string,
    { customerEmail }: CorrectEmailDto,
  ): Promise<{ link: string }> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.lockByLink(manager, link);
      if (!booking.customerEmail || !this.canCorrectEmail(booking)) {
        throw new ConflictException(
          'Ya no se puede cambiar el correo de esta reserva',
        );
      }
      if (booking.customerEmail !== customerEmail) {
        booking.customerEmail = customerEmail;
        await manager.save(booking);
        await this.events.record(
          manager,
          booking.id,
          BookingEventType.EMAIL_CORRECTED,
          CUSTOMER,
        );
        if (booking.status === BookingStatus.CONFIRMED) {
          await this.notificationsService.notifyCustomer(
            booking,
            NotificationType.CONFIRMATION,
            manager,
          );
        }
      }
      return { link: this.linkOf(booking) };
    });
  }

  private canCorrectEmail({
    status,
    userId,
    depositCents,
  }: Pick<Booking, 'status' | 'userId' | 'depositCents'>): boolean {
    return BUSY.includes(status) && !userId && depositCents > 0;
  }

  private canCorrectPhone({
    status,
    userId,
    depositCents,
  }: Pick<Booking, 'status' | 'userId' | 'depositCents'>): boolean {
    return status === BookingStatus.CONFIRMED && !userId && depositCents > 0;
  }

  private async paidCents(
    manager: EntityManager,
    booking: Booking,
    onlyDeposit = false,
  ): Promise<number> {
    const paid = await manager.sum(Payment, 'amountCents', {
      bookingId: booking.id,
      status: PaymentStatus.APPROVED,
      ...(onlyDeposit && { provider: In(DEPOSIT_PROVIDERS) }),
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
   * El negocio puede cancelar hasta que empiece la reserva (lluvia,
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
      // Si la plata ya entró hay que devolverla, y eso solo lo sabe el negocio.
      if (await this.findUnanswered(manager, booking.id)) {
        throw new ConflictException(
          'Primero di si te llegó el pago de esta reserva',
        );
      }
      if (!booking.byBusiness && booking.startTime <= new Date()) {
        throw new BadRequestException(
          'No se puede cancelar una reserva que ya empezó',
        );
      }

      await this.cancelLocked(
        manager,
        booking,
        CancellationReason.BUSINESS,
        fromBusiness(userId),
      );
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
    by: Actor,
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
        ...(!refundsDeposit && { provider: Not(In(DEPOSIT_PROVIDERS)) }),
      },
      { status: PaymentStatus.REFUND_PENDING },
    );
    await this.events.record(
      manager,
      booking.id,
      BookingEventType.CANCELLED,
      by,
      { reason },
    );
    await this.notificationsService.cancelPending(booking.id, manager);
  }

  /**
   * Un pago puede aprobarse después de vencer la reserva (PSE tarda). Si la hora
   * sigue libre se recupera; devuelve false si ya no se puede. Quien pagó directo
   * puede estar ya en el sitio: se recupera hasta que termine.
   */
  async reviveLocked(
    manager: EntityManager,
    booking: Booking,
    until: Date = booking.startTime,
  ): Promise<boolean> {
    const recoverable =
      booking.status === BookingStatus.CANCELLED &&
      (booking.cancellationReason === CancellationReason.EXPIRED ||
        booking.cancellationReason === CancellationReason.PAYMENT_REJECTED);
    if (!recoverable) return false;

    if (until <= new Date()) return false;
    const service = await manager.findOne(Service, {
      where: { id: booking.serviceId, isActive: true },
      lock: { mode: 'for_no_key_update' },
    });
    // Quien atiende pudo irse, o tomar otra cita, mientras llegaba el pago.
    const isThere =
      !booking.staffMemberId ||
      (await manager.findOne(StaffMember, {
        where: { id: booking.staffMemberId },
        lock: { mode: 'for_no_key_update' },
      })) !== null;
    // Si el negocio cerró o lo suspendieron, el pago tardío se devuelve.
    const isOpen = await manager.exists(Business, {
      where: { id: booking.businessId, status: BusinessStatus.ACTIVE },
    });
    if (
      !service ||
      !isThere ||
      !isOpen ||
      !(await this.availability.isFree(manager, resourceOf(booking), booking))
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

  /** El anticipo directo por el que el negocio no ha dicho si le llegó. */
  findUnanswered(
    manager: EntityManager,
    bookingId: string,
  ): Promise<Payment | null> {
    return manager.findOne(Payment, {
      where: {
        bookingId,
        provider: PaymentProvider.DIRECT,
        status: PaymentStatus.PENDING,
      },
    });
  }

  isHoldExpired({ expiresAt }: Booking): boolean {
    return expiresAt !== null && expiresAt.getTime() <= Date.now();
  }

  /**
   * Lo pagado al negocio lo confirma una persona, así que se guarda más, pero
   * nunca pasada la hora de empezar.
   */
  private holdUntil({ startTime }: Range, isDirect: boolean): Date {
    const now = Date.now();
    const short = now + PENDING_HOLD_MINUTES * MINUTE_MS;
    if (!isDirect) return new Date(short);
    const long = now + DIRECT_HOLD_HOURS * HOUR_MS;
    return new Date(Math.min(long, Math.max(+startTime, short)));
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

  /**
   * Cancela las reservas sin pagar cuyo plazo venció. Si el anticipo era directo,
   * pudo pagar y que el negocio no lo viera: la pregunta le queda pendiente.
   */
  async expirePending(filters: FindOptionsWhere<Booking>[]): Promise<void> {
    const overdue = await this.bookingsRepository.find({
      select: { id: true },
      where: filters.map((filter) => ({
        ...filter,
        status: BookingStatus.PENDING,
        expiresAt: LessThanOrEqual(new Date()),
      })),
    });

    for (const { id } of overdue) {
      await this.dataSource.transaction(async (manager) => {
        const booking = await this.lockBooking(manager, id);
        // Pudo pagarse o cancelarse mientras esperaba el bloqueo.
        if (booking.status !== BookingStatus.PENDING) return;
        await this.cancelLocked(
          manager,
          booking,
          CancellationReason.EXPIRED,
          SYSTEM,
        );
        if (await this.findUnanswered(manager, id)) {
          const type = NotificationType.CANCELLATION;
          await this.notificationsService.notifyCustomer(
            booking,
            type,
            manager,
          );
          await this.notifyOwner(manager, booking, type);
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
        { serviceId: service.id },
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
    if (percentage === 0) return 0;
    const pesos = Math.round((totalCents * percentage) / 100 / 100);
    return Math.min(totalCents, Math.max(1, pesos) * 100);
  }

  private async findViews(
    where: FindOptionsWhere<Booking> | FindOptionsWhere<Booking>[],
  ): Promise<BookingView[]> {
    const bookings = await this.bookingsRepository.find({
      where,
      relations: {
        service: true,
        business: true,
        user: true,
        staffMember: true,
      },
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

    const now = new Date();
    return bookings.map((b) => {
      const own = paymentsOf.get(b.id) ?? [];
      const sum = (status: PaymentStatus) =>
        own
          .filter((p) => p.status === status)
          .reduce((total, p) => total + p.amountCents, 0);
      const paidCents = sum(PaymentStatus.APPROVED);
      const depositPaidCents = own
        .filter(
          (p) =>
            p.status === PaymentStatus.APPROVED &&
            DEPOSIT_PROVIDERS.includes(p.provider),
        )
        .reduce((total, p) => total + p.amountCents, 0);
      const refundCents = sum(PaymentStatus.REFUND_PENDING);
      const owes = PLAYED_OR_BOOKED.includes(b.status) && !b.noShowAt;

      return {
        id: b.id,
        userId: b.userId,
        byBusiness: b.byBusiness,
        source: b.source,
        businessId: b.businessId,
        serviceId: b.serviceId,
        staffMemberId: b.staffMemberId,
        seriesId: b.seriesId,
        status: b.status,
        cancellationReason: b.cancellationReason,
        totalCents: b.totalCents,
        depositCents: b.depositCents,
        paidCents,
        depositPaidCents,
        balanceCents: owes ? Math.max(0, b.totalCents - paidCents) : 0,
        creditCents: owes ? Math.max(0, paidCents - b.totalCents) : 0,
        refundCents,
        refundedCents: sum(PaymentStatus.REFUNDED),
        notes: b.notes,
        createdAt: b.createdAt,
        cancelledAt: b.cancelledAt,
        expiresAt: b.status === BookingStatus.PENDING ? b.expiresAt : null,
        awaitsAnswer: own.some(
          (p) =>
            p.provider === PaymentProvider.DIRECT &&
            p.status === PaymentStatus.PENDING,
        ),
        isDirect: own.some((p) => p.provider === PaymentProvider.DIRECT),
        startTime: b.startTime,
        endTime: b.endTime,
        day: workdayOf(b.business, b.startTime),
        businessToday: workdayOf(b.business, now),
        noShow: b.noShowAt !== null,
        serviceName: b.service.name,
        serviceKind: b.service.kind,
        staffName: b.staffMember?.name ?? null,
        businessVertical: b.business.vertical,
        businessName: b.business.name,
        businessCity: b.business.city,
        businessAddress: b.business.address,
        businessPhone: b.business.phone,
        paymentStatus: refundCents
          ? PaymentStatus.REFUND_PENDING
          : (own.at(-1)?.status ?? null),
        customer: {
          fullName: b.user?.fullName ?? b.customerName ?? 'Sin nombre',
          email: b.user?.email ?? b.customerEmail,
          phone: b.user?.phone ?? b.customerPhone,
        },
      };
    });
  }
}
