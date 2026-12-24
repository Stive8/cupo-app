import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PaymentProvider } from '../../payments/entities/payment.entity';
import { User } from '../../users/entities/user.entity';
import { Booking, CancellationReason } from './booking.entity';

export enum BookingEventType {
  CREATED = 'created',
  /** Entró el anticipo: por la app, o el negocio confirmó que le llegó. */
  PAID = 'paid',
  /** Dice que ya le pagó el anticipo al negocio. */
  PAYMENT_REPORTED = 'payment_reported',
  MOVED = 'moved',
  PHONE_CORRECTED = 'phone_corrected',
  EMAIL_CORRECTED = 'email_corrected',
  COLLECTED = 'collected',
  COLLECT_UNDONE = 'collect_undone',
  NO_SHOW = 'no_show',
  NO_SHOW_UNDONE = 'no_show_undone',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  REFUND_UNDONE = 'refund_undone',
}

export enum BookingActor {
  CUSTOMER = 'customer',
  BUSINESS = 'business',
  /** Nadie la tocó: venció, o respondió la pasarela de pagos. */
  SYSTEM = 'system',
}

/** Dónde y a qué hora estaba una reserva, con los nombres de ese momento. */
export interface BookingPlace {
  startTime: string;
  endTime: string;
  serviceName: string;
  staffName: string | null;
  totalCents: number;
}

/** Lo que hace falta para contar qué pasó. Nunca lleva datos del cliente. */
export interface BookingEventDetails {
  from?: BookingPlace;
  to?: BookingPlace;
  amountCents?: number;
  provider?: PaymentProvider;
  reason?: CancellationReason;
  /** El pago llegó cuando la hora ya no se podía recuperar. */
  tooLate?: boolean;
}

/** Algo que le pasó a una reserva. Solo se agregan: ninguno se cambia ni se borra. */
@Entity('booking_events')
@Index('IDX_booking_events_booking', ['bookingId', 'createdAt'])
export class BookingEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId: string;

  @ManyToOne(() => Booking)
  @JoinColumn({ name: 'booking_id' })
  booking: Booking;

  @Column({ type: 'enum', enum: BookingEventType })
  type: BookingEventType;

  @Column({ type: 'enum', enum: BookingActor })
  actor: BookingActor;

  /** Quién del negocio; null si fue el cliente o el sistema. */
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ type: 'jsonb', default: {} })
  details: BookingEventDetails;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
