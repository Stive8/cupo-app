import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { DataSource, EntityManager, Not, Repository } from 'typeorm';
import { BookingsService } from '../bookings/bookings.service';
import {
  Booking,
  BookingStatus,
  CancellationReason,
} from '../bookings/entities/booking.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Business } from '../businesses/entities/business.entity';
import { UserRole } from '../users/entities/user.entity';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import {
  Payment,
  PaymentProvider,
  PaymentStatus,
} from './entities/payment.entity';
import { CollectPaymentDto } from './dto/collect-payment.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { SimulatePaymentDto } from './dto/simulate-payment.dto';
import {
  WompiEvent,
  WompiTransaction,
} from './interfaces/wompi-event.interface';

const CURRENCY = 'COP';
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
  ) {}

  /**
   * Devuelve los datos para pagar el depósito. Repetir la llamada entrega el mismo
   * pago pendiente, para que el cliente pueda recargar la página.
   */
  initiate(userId: string, dto: CreatePaymentDto) {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.bookingsService.lockBooking(
        manager,
        dto.bookingId,
      );
      if (booking.userId !== userId) {
        throw new ForbiddenException('No tienes acceso a esta reserva');
      }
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
        publicKey: this.config.get<string>('WOMPI_PUBLIC_KEY') || null,
        integritySignature: this.buildIntegritySignature(
          payment.reference,
          payment.amountCents,
        ),
        simulated: this.isSimulationEnabled(),
      };
    });
  }

  /** Aprueba o rechaza el depósito sin Wompi. Solo existe en modo de pruebas. */
  async simulate(
    userId: string,
    bookingId: string,
    dto: SimulatePaymentDto,
  ): Promise<void> {
    if (!this.isSimulationEnabled()) {
      throw new NotFoundException('Los pagos simulados no están habilitados');
    }
    const { reference, amountCents } = await this.initiate(userId, {
      bookingId,
    });
    await this.settle({
      id: `simulado-${randomUUID()}`,
      reference,
      status: dto.outcome === 'approved' ? 'APPROVED' : 'DECLINED',
      amount_in_cents: amountCents,
    });
  }

  /** El negocio anota que le pagaron en el sitio todo lo que faltaba. */
  collect(
    bookingId: string,
    userId: string,
    { provider }: CollectPaymentDto,
  ): Promise<Payment> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await this.bookingsService.lockBooking(
        manager,
        bookingId,
      );
      await this.businessesService.findOneManaged(booking.businessId, userId);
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
      return manager.save(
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
    });
  }

  /** Borra un cobro anotado por error. Lo que entró por la app no se toca. */
  async undoCollect(paymentId: string, userId: string): Promise<void> {
    const payment = await this.paymentsRepository.findOne({
      where: { id: paymentId, provider: Not(PaymentProvider.WOMPI) },
      relations: { booking: true },
    });
    if (!payment) {
      throw new NotFoundException('Cobro no encontrado');
    }
    await this.businessesService.findOneManaged(
      payment.booking.businessId,
      userId,
    );
    const result = await this.paymentsRepository.softDelete({
      id: paymentId,
      status: PaymentStatus.APPROVED,
    });
    if (!result.affected) {
      throw new ConflictException('Este cobro ya no se puede deshacer');
    }
  }

  /** El negocio registra que ya devolvió el dinero de una reserva cancelada. */
  async markRefunded(bookingId: string, userId: string): Promise<void> {
    const booking = await this.bookingsService.findById(bookingId);
    await this.businessesService.findOneManaged(booking.businessId, userId);
    const result = await this.paymentsRepository.update(
      { bookingId, status: PaymentStatus.REFUND_PENDING },
      { status: PaymentStatus.REFUNDED, refundedAt: new Date() },
    );
    if (!result.affected) {
      throw new ConflictException(
        'Esta reserva no tiene devoluciones pendientes',
      );
    }
  }

  /** Deshace la marca de devolución. */
  async undoRefunded(bookingId: string, userId: string): Promise<void> {
    const booking = await this.bookingsService.findById(bookingId);
    await this.businessesService.findOneManaged(booking.businessId, userId);
    const result = await this.paymentsRepository.update(
      {
        bookingId,
        status: PaymentStatus.REFUNDED,
      },
      { status: PaymentStatus.REFUND_PENDING, refundedAt: null },
    );
    if (!result.affected) {
      throw new ConflictException('Esta reserva no tiene devoluciones hechas');
    }
  }

  async findOneByBooking(
    bookingId: string,
    user: JwtPayload,
  ): Promise<Payment | null> {
    const booking = await this.bookingsService.findById(bookingId);

    if (user.role === UserRole.CUSTOMER) {
      if (booking.userId !== user.sub) {
        throw new ForbiddenException('No tienes acceso a esta reserva');
      }
    } else {
      await this.businessesService.findOneManaged(booking.businessId, user.sub);
    }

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
    transactionId: string,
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

    const canConfirm =
      booking.status === BookingStatus.PENDING ||
      (await this.bookingsService.reviveLocked(manager, booking));
    if (!canConfirm) {
      payment.status = PaymentStatus.REFUND_PENDING;
      await manager.save(payment);
      return;
    }

    payment.status = PaymentStatus.APPROVED;
    booking.status = BookingStatus.CONFIRMED;
    await manager.save(payment);
    await manager.save(booking);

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
    transactionId: string,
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
      );
      await this.notificationsService.scheduleBookingCancelled(
        booking.userId!,
        booking.id,
        manager,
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

    if (booking.status === BookingStatus.CONFIRMED) {
      await this.bookingsService.cancelLocked(
        manager,
        booking,
        CancellationReason.BUSINESS,
      );
      const business = await this.findBusiness(manager, booking);
      for (const userId of [booking.userId!, business.ownerId]) {
        await this.notificationsService.scheduleBookingCancelled(
          userId,
          booking.id,
          manager,
        );
      }
    }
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

  private isSimulationEnabled(): boolean {
    return (
      this.config.get<string>('PAYMENTS_SIMULATED') === 'true' &&
      this.config.get<string>('NODE_ENV') !== 'production'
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
