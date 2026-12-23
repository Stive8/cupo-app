import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import {
  DataSource,
  EntityManager,
  In,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import {
  Actor,
  BookingEventsService,
  CUSTOMER,
  fromBusiness,
  SYSTEM,
} from '../bookings/booking-events.service';
import { BookingsService } from '../bookings/bookings.service';
import {
  Booking,
  BookingStatus,
  CancellationReason,
} from '../bookings/entities/booking.entity';
import { BookingEventType } from '../bookings/entities/booking-event.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  Business,
  DirectPayment,
} from '../businesses/entities/business.entity';
import { NotificationType } from '../notifications/entities/notification.entity';
import { isTestMode } from '../common/test-mode';
import {
  DEPOSIT_PROVIDERS,
  Payment,
  PaymentProvider,
  PaymentStatus,
} from './entities/payment.entity';
import { CollectPaymentDto } from './dto/collect-payment.dto';
import { SimulatePaymentDto } from './dto/simulate-payment.dto';
import {
  WompiEvent,
  WompiTransaction,
} from './interfaces/wompi-event.interface';

const CURRENCY = 'COP';
/** Con el dato para pagar por la app, o con la cuenta del negocio si lo recibe directo. */
export interface Checkout {
  amountCents: number;
  currency: string;
  direct: DirectPayment | null;
  paymentId: string | null;
  reference: string | null;
  publicKey: string | null;
  integritySignature: string | null;
  simulated: boolean;
}

const SIGNED_FIELDS = [
  'transaction.id',
  'transaction.status',
  'transaction.amount_in_cents',
];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Payment)
    private readonly paymentsRepository: Repository<Payment>,
    private readonly bookingsService: BookingsService,
    private readonly businessesService: BusinessesService,
    private readonly notificationsService: NotificationsService,
    private readonly events: BookingEventsService,
  ) {}

  /**
   * Devuelve los datos para pagar el depósito. Repetir la llamada entrega el mismo
   * pago pendiente, para que el cliente pueda recargar la página.
   */
  initiate(link: string): Promise<Checkout> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.bookingsService.lockByLink(manager, link);
      if (
        booking.status === BookingStatus.CANCELLED ||
        this.isExpired(booking)
      ) {
        throw new ConflictException(
          'Esta reserva venció o fue cancelada. Elige otro horario',
        );
      }
      if (booking.status !== BookingStatus.PENDING) {
        throw new ConflictException('Esta reserva ya está pagada');
      }
      if (this.bookingsService.isUnderReview(booking)) {
        throw new ConflictException('El negocio está revisando tu pago');
      }

      const direct = await this.businessesService.findDirectPayment(
        booking.businessId,
        manager,
      );
      if (direct) {
        return {
          amountCents: booking.depositCents,
          currency: CURRENCY,
          direct,
          paymentId: null,
          reference: null,
          publicKey: null,
          integritySignature: null,
          simulated: false,
        };
      }

      const payment =
        (await manager.findOne(Payment, {
          where: { bookingId: booking.id, status: PaymentStatus.PENDING },
        })) ??
        (await manager.save(
          manager.create(Payment, {
            bookingId: booking.id,
            provider: PaymentProvider.WOMPI,
            reference: randomUUID(),
            providerReference: null,
            amountCents: booking.depositCents,
            currency: CURRENCY,
            status: PaymentStatus.PENDING,
          }),
        ));

      return {
        paymentId: payment.id,
        reference: payment.reference,
        amountCents: payment.amountCents,
        currency: payment.currency,
        direct: null,
        publicKey: this.config.get<string>('WOMPI_PUBLIC_KEY') || null,
        integritySignature: this.buildIntegritySignature(
          payment.reference,
          payment.amountCents,
        ),
        simulated: isTestMode(this.config),
      };
    });
  }

  /** Aprueba o rechaza el depósito sin Wompi. Solo existe en modo de pruebas. */
  async simulate(link: string, dto: SimulatePaymentDto): Promise<void> {
    if (!isTestMode(this.config)) {
      throw new NotFoundException('Los pagos simulados no están habilitados');
    }
    const { reference, amountCents } = await this.initiate(link);
    if (!reference) {
      throw new ConflictException('A este negocio se le paga directo');
    }
    await this.settle({
      id: `simulado-${randomUUID()}`,
      reference,
      status: dto.outcome === 'approved' ? 'APPROVED' : 'DECLINED',
      amount_in_cents: amountCents,
    });
  }

  /**
   * Quien reservó dice que ya le pagó al negocio. La hora se guarda hasta que el
   * negocio responda: soltarla sola dejaría sin hora a quien sí pagó. Si avisó
   * tarde y ya no está libre, el aviso queda para que el negocio le devuelva.
   */
  reportDirect(link: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.bookingsService.lockByLink(manager, link);
      if (await this.findUnanswered(manager, booking.id)) return;
      const isDirect = await this.businessesService.findDirectPayment(
        booking.businessId,
        manager,
      );
      if (!isDirect || !this.bookingsService.canReportPayment(booking)) {
        throw new ConflictException('Esta reserva ya no espera un pago');
      }
      if (
        booking.status === BookingStatus.CANCELLED &&
        (await this.bookingsService.reviveLocked(
          manager,
          booking,
          booking.endTime,
        ))
      ) {
        booking.status = BookingStatus.PENDING;
      }
      await this.createDirect(manager, booking);
      await this.events.record(
        manager,
        booking.id,
        BookingEventType.PAYMENT_REPORTED,
        CUSTOMER,
        { amountCents: booking.depositCents },
      );
      const { ownerId } = await this.findBusiness(manager, booking);
      await this.notificationsService.notifyOwner(
        ownerId,
        booking,
        NotificationType.PAYMENT_REPORTED,
        manager,
      );
    });
  }

  private async createDirect(
    manager: EntityManager,
    booking: Booking,
  ): Promise<Payment> {
    booking.paymentReportedAt = new Date();
    await manager.save(booking);
    return manager.save(
      manager.create(Payment, {
        bookingId: booking.id,
        provider: PaymentProvider.DIRECT,
        reference: randomUUID(),
        providerReference: null,
        amountCents: booking.depositCents,
        currency: CURRENCY,
        status: PaymentStatus.PENDING,
      }),
    );
  }

  private findUnanswered(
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

  /**
   * El negocio dice si le llegó: la reserva queda en firme, o la hora queda libre.
   * Si le llegó, no hace falta que el cliente haya avisado.
   */
  answerDirect(
    bookingId: string,
    userId: string,
    received: boolean,
  ): Promise<void> {
    return this.changeOwn(bookingId, userId, async (manager, booking) => {
      let payment = await this.findUnanswered(manager, bookingId);
      if (
        !payment &&
        received &&
        booking.status === BookingStatus.PENDING &&
        (await this.businessesService.findDirectPayment(
          booking.businessId,
          manager,
        ))
      ) {
        payment = await this.createDirect(manager, booking);
      }
      if (!payment) {
        throw new ConflictException(
          'Esta reserva no tiene un pago por confirmar',
        );
      }
      const by = fromBusiness(userId);
      await (received
        ? this.applyApproved(manager, booking, payment, null, by)
        : this.applyRejected(manager, booking, payment, null, by));
    });
  }

  /** El negocio anota que le pagaron en el sitio todo lo que faltaba. */
  collect(
    bookingId: string,
    userId: string,
    { provider }: CollectPaymentDto,
  ): Promise<Payment> {
    return this.changeOwn(bookingId, userId, async (manager, booking) => {
      if (
        booking.status !== BookingStatus.CONFIRMED &&
        booking.status !== BookingStatus.COMPLETED
      ) {
        throw new ConflictException('Esta reserva no se puede cobrar');
      }
      const paid = await manager.sum(Payment, 'amountCents', {
        bookingId,
        status: PaymentStatus.APPROVED,
      });
      const balanceCents = booking.totalCents - (paid ?? 0);
      if (balanceCents <= 0) {
        throw new ConflictException('Esta reserva ya está pagada');
      }
      const payment = await manager.save(
        manager.create(Payment, {
          bookingId,
          provider,
          reference: randomUUID(),
          providerReference: null,
          amountCents: balanceCents,
          currency: CURRENCY,
          status: PaymentStatus.APPROVED,
          paidAt: new Date(),
        }),
      );
      await this.events.record(
        manager,
        bookingId,
        BookingEventType.COLLECTED,
        fromBusiness(userId),
        { amountCents: balanceCents, provider },
      );
      return payment;
    });
  }

  /** Borra un cobro anotado por error. El anticipo no se toca. */
  async undoCollect(paymentId: string, userId: string): Promise<void> {
    const payment = await this.paymentsRepository.findOne({
      where: { id: paymentId, provider: Not(In(DEPOSIT_PROVIDERS)) },
    });
    if (!payment) {
      throw new NotFoundException('Cobro no encontrado');
    }
    await this.changeOwn(payment.bookingId, userId, async (manager) => {
      const result = await manager.softDelete(Payment, {
        id: paymentId,
        status: PaymentStatus.APPROVED,
        deletedAt: IsNull(),
      });
      if (!result.affected) {
        throw new ConflictException('Este cobro ya no se puede deshacer');
      }
      await this.events.record(
        manager,
        payment.bookingId,
        BookingEventType.COLLECT_UNDONE,
        fromBusiness(userId),
        { amountCents: payment.amountCents, provider: payment.provider },
      );
    });
  }

  /** El negocio registra que ya devolvió el dinero de una reserva cancelada. */
  markRefunded(bookingId: string, userId: string): Promise<void> {
    return this.changeRefund(bookingId, userId, true);
  }

  /** Deshace la marca de devolución. */
  undoRefunded(bookingId: string, userId: string): Promise<void> {
    return this.changeRefund(bookingId, userId, false);
  }

  private changeRefund(
    bookingId: string,
    userId: string,
    refunded: boolean,
  ): Promise<void> {
    return this.changeOwn(bookingId, userId, async (manager) => {
      const where = {
        bookingId,
        status: refunded
          ? PaymentStatus.REFUND_PENDING
          : PaymentStatus.REFUNDED,
      };
      const amountCents = await manager.sum(Payment, 'amountCents', where);
      if (!amountCents) {
        throw new ConflictException(
          refunded
            ? 'Esta reserva no tiene devoluciones pendientes'
            : 'Esta reserva no tiene devoluciones hechas',
        );
      }
      await manager.update(
        Payment,
        where,
        refunded
          ? { status: PaymentStatus.REFUNDED, refundedAt: new Date() }
          : { status: PaymentStatus.REFUND_PENDING, refundedAt: null },
      );
      await this.events.record(
        manager,
        bookingId,
        refunded ? BookingEventType.REFUNDED : BookingEventType.REFUND_UNDONE,
        fromBusiness(userId),
        { amountCents },
      );
    });
  }

  /** Cambia los pagos de una reserva del negocio, que queda bloqueada mientras tanto. */
  private changeOwn<T>(
    bookingId: string,
    userId: string,
    change: (manager: EntityManager, booking: Booking) => Promise<T>,
  ): Promise<T> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.bookingsService.lockBooking(
        manager,
        bookingId,
      );
      await this.businessesService.findOneManaged(
        booking.businessId,
        userId,
        manager,
      );
      return change(manager, booking);
    });
  }

  async findOneByBooking(
    bookingId: string,
    userId: string,
  ): Promise<Payment | null> {
    const booking = await this.bookingsService.findById(bookingId);
    await this.businessesService.findOneManaged(booking.businessId, userId);

    return this.paymentsRepository.findOne({
      where: { bookingId },
      order: { createdAt: 'DESC' },
    });
  }

  async handleWebhook(event: WompiEvent): Promise<void> {
    if (!this.isWellFormed(event)) {
      throw new BadRequestException('Evento de Wompi inválido');
    }
    if (!this.isSignatureValid(event)) {
      throw new UnauthorizedException('Firma de webhook inválida');
    }
    await this.settle(event.data.transaction);
  }

  /** Aplica el resultado de una transacción. Repetir el mismo evento no cambia nada. */
  private async settle(transaction: WompiTransaction): Promise<void> {
    const found = await this.paymentsRepository.findOne({
      where: { reference: transaction.reference },
    });
    if (!found) {
      throw new NotFoundException('Pago no encontrado');
    }
    if (transaction.amount_in_cents !== found.amountCents) {
      this.logger.error(
        `Monto inesperado en el pago ${found.id}: ${transaction.amount_in_cents}`,
      );
      throw new BadRequestException('El monto no coincide con el depósito');
    }

    await this.dataSource.transaction(async (manager) => {
      // Siempre reserva y luego pago, igual que al cancelar, para no interbloquearse.
      const booking = await this.bookingsService.lockBooking(
        manager,
        found.bookingId,
      );
      const payment = await manager.findOneOrFail(Payment, {
        where: { id: found.id },
        lock: { mode: 'pessimistic_write' },
      });
      // Wompi no firma la referencia: una transacción no puede pagar dos reservas.
      const reused = await manager.exists(Payment, {
        where: { providerReference: transaction.id, id: Not(payment.id) },
      });
      if (reused) {
        throw new ConflictException('La transacción ya se usó en otro pago');
      }

      switch (transaction.status) {
        case 'PENDING':
          if (payment.status === PaymentStatus.PENDING) {
            payment.providerReference = transaction.id;
            await manager.save(payment);
          }
          return;
        case 'APPROVED':
          return this.applyApproved(manager, booking, payment, transaction.id);
        case 'VOIDED':
          if (
            payment.status === PaymentStatus.APPROVED ||
            payment.status === PaymentStatus.REFUND_PENDING
          ) {
            return this.applyVoided(manager, booking, payment);
          }
          return this.applyRejected(manager, booking, payment, transaction.id);
        default:
          return this.applyRejected(manager, booking, payment, transaction.id);
      }
    });
  }

  private async applyApproved(
    manager: EntityManager,
    booking: Booking,
    payment: Payment,
    transactionId: string | null,
    by: Actor = CUSTOMER,
  ): Promise<void> {
    // Un intento rechazado puede reintentarse y aprobarse con la misma referencia.
    if (
      payment.status !== PaymentStatus.PENDING &&
      payment.status !== PaymentStatus.REJECTED
    ) {
      return;
    }
    payment.providerReference = transactionId;
    payment.paidAt = new Date();

    const isDirect = payment.provider === PaymentProvider.DIRECT;
    const canConfirm =
      booking.status === BookingStatus.PENDING ||
      (await this.bookingsService.reviveLocked(
        manager,
        booking,
        isDirect ? booking.endTime : undefined,
      ));
    if (!canConfirm) {
      payment.status = PaymentStatus.REFUND_PENDING;
      await manager.save(payment);
      await this.events.record(
        manager,
        booking.id,
        BookingEventType.PAID,
        isDirect ? by : SYSTEM,
        { amountCents: payment.amountCents, tooLate: true },
      );
      await this.notifyCancelled(manager, booking);
      return;
    }

    payment.status = PaymentStatus.APPROVED;
    booking.status = BookingStatus.CONFIRMED;
    await manager.save(payment);
    await manager.save(booking);
    await this.events.record(manager, booking.id, BookingEventType.PAID, by, {
      amountCents: payment.amountCents,
      provider: payment.provider,
    });

    const business = await this.findBusiness(manager, booking);
    await this.notificationsService.scheduleBookingConfirmed(
      booking,
      business.ownerId,
      manager,
    );
  }

  private async applyRejected(
    manager: EntityManager,
    booking: Booking,
    payment: Payment,
    transactionId: string | null,
    by: Actor = SYSTEM,
  ): Promise<void> {
    if (payment.status !== PaymentStatus.PENDING) return;
    payment.status = PaymentStatus.REJECTED;
    payment.providerReference = transactionId;
    await manager.save(payment);

    if (booking.status === BookingStatus.PENDING) {
      await this.bookingsService.cancelLocked(
        manager,
        booking,
        CancellationReason.PAYMENT_REJECTED,
        by,
      );
      await this.notificationsService.notifyCustomer(
        booking,
        NotificationType.CANCELLATION,
        manager,
      );
    } else if (payment.provider === PaymentProvider.DIRECT) {
      // Avisó tarde y ya estaba cancelada: solo cambia la razón que ve.
      const reason = CancellationReason.PAYMENT_REJECTED;
      booking.cancellationReason = reason;
      await manager.save(booking);
      await this.events.record(
        manager,
        booking.id,
        BookingEventType.CANCELLED,
        by,
        { reason },
      );
    }
  }

  /** Wompi anuló un pago ya aprobado: el dinero volvió al cliente. */
  private async applyVoided(
    manager: EntityManager,
    booking: Booking,
    payment: Payment,
  ): Promise<void> {
    payment.status = PaymentStatus.REFUNDED;
    payment.refundedAt = new Date();
    await manager.save(payment);
    await this.events.record(
      manager,
      booking.id,
      BookingEventType.REFUNDED,
      SYSTEM,
      { amountCents: payment.amountCents },
    );

    if (booking.status === BookingStatus.CONFIRMED) {
      await this.bookingsService.cancelLocked(
        manager,
        booking,
        CancellationReason.BUSINESS,
        SYSTEM,
      );
      await this.notifyCancelled(manager, booking);
    }
  }

  private async notifyCancelled(
    manager: EntityManager,
    booking: Booking,
  ): Promise<void> {
    const { ownerId } = await this.findBusiness(manager, booking);
    const type = NotificationType.CANCELLATION;
    await this.notificationsService.notifyCustomer(booking, type, manager);
    await this.notificationsService.notifyOwner(
      ownerId,
      booking,
      type,
      manager,
    );
  }

  private findBusiness(
    manager: EntityManager,
    booking: Booking,
  ): Promise<Business> {
    return manager.findOneOrFail(Business, {
      where: { id: booking.businessId },
      withDeleted: true,
    });
  }

  private isExpired(booking: Booking): boolean {
    return (
      booking.status === BookingStatus.PENDING &&
      this.bookingsService.isHoldExpired(booking)
    );
  }

  private isWellFormed(event: WompiEvent): boolean {
    const transaction = event?.data?.transaction;
    return (
      typeof transaction?.id === 'string' &&
      typeof transaction.reference === 'string' &&
      typeof transaction.status === 'string' &&
      typeof transaction.amount_in_cents === 'number' &&
      typeof event.signature?.checksum === 'string' &&
      Array.isArray(event.signature.properties)
    );
  }

  private buildIntegritySignature(
    reference: string,
    amountCents: number,
  ): string {
    const secret = this.config.get<string>('WOMPI_INTEGRITY_SECRET') ?? '';
    return createHash('sha256')
      .update(`${reference}${amountCents}${CURRENCY}${secret}`)
      .digest('hex');
  }

  private isSignatureValid(event: WompiEvent): boolean {
    const secret = this.config.get<string>('WOMPI_EVENTS_SECRET');
    // Sin secreto cualquiera podría firmar; y el estado y el monto deben ir firmados.
    if (
      !secret ||
      !SIGNED_FIELDS.every((field) =>
        event.signature.properties.includes(field),
      )
    ) {
      return false;
    }
    const data = event.data as unknown as Record<string, unknown>;

    const concatenatedValues = event.signature.properties
      .map((path) => this.readPath(data, path))
      .join('');

    const expected = createHash('sha256')
      .update(`${concatenatedValues}${event.timestamp}${secret}`)
      .digest('hex');

    const received = event.signature.checksum;
    const a = Buffer.from(expected);
    const b = Buffer.from(received.toLowerCase());
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private readPath(source: Record<string, unknown>, path: string): string {
    const value = path
      .split('.')
      .reduce<unknown>(
        (acc, key) => (acc as Record<string, unknown>)?.[key],
        source,
      );
    return String(value ?? '');
  }
}
