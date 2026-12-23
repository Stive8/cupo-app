import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Booking } from '../../bookings/entities/booking.entity';

export enum PaymentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  /** Pagado, pero la reserva no sigue en pie: hay que devolver el dinero. */
  REFUND_PENDING = 'refund_pending',
  REFUNDED = 'refunded',
}

/** De dónde vino el dinero. Lo cobrado en el sitio lo anota el negocio. */
export enum PaymentProvider {
  WOMPI = 'wompi',
  /** El anticipo que el cliente le pagó al negocio por Nequi o Bre-B. */
  DIRECT = 'direct',
  CASH = 'cash',
  TRANSFER = 'transfer',
}

/** Con los que entra el anticipo. Con los demás, el negocio cobra en el sitio. */
export const DEPOSIT_PROVIDERS = [
  PaymentProvider.WOMPI,
  PaymentProvider.DIRECT,
];

@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId: string;

  @ManyToOne(() => Booking)
  @JoinColumn({ name: 'booking_id' })
  booking: Booking;

  @Column({ type: 'varchar', default: PaymentProvider.WOMPI })
  provider: PaymentProvider;

  @Column({ unique: true })
  reference: string;

  @Column({ name: 'provider_reference', type: 'varchar', nullable: true })
  providerReference: string | null;

  @Column({ name: 'amount_cents', type: 'int' })
  amountCents: number;

  @Column({ type: 'varchar', length: 3, default: 'COP' })
  currency: string;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** Cuándo entró el dinero. */
  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  /** Cuándo se devolvió. */
  @Column({ name: 'refunded_at', type: 'timestamptz', nullable: true })
  refundedAt: Date | null;

  /** Un cobro anotado por error se borra. */
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
