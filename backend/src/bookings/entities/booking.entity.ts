import {
  Column,
  CreateDateColumn,
  Entity,
  Exclusion,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Business } from '../../businesses/entities/business.entity';
import { StaffMember } from '../../businesses/entities/staff-member.entity';
import { Service } from '../../services/entities/service.entity';

export enum BookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
}

export enum CancellationReason {
  CUSTOMER = 'customer',
  BUSINESS = 'business',
  EXPIRED = 'expired',
  PAYMENT_REJECTED = 'payment_rejected',
}

/** Por dónde llegó la reserva. */
export enum BookingSource {
  /** Encontró el negocio en la portada de Reservanza. */
  MARKETPLACE = 'marketplace',
  /** Entró directo a la página del negocio, por su enlace. */
  LINK = 'link',
  /** La anotó el negocio. */
  BUSINESS = 'business',
}

/**
 * La base de datos impide que dos reservas activas del mismo recurso se crucen
 * (restricción "EX_bookings_no_overlap"). El recurso es la cancha o, en los
 * verticales con empleados, la persona que atiende.
 */
@Entity('bookings')
@Index('IDX_bookings_business_start', ['businessId', 'startTime'])
@Index('IDX_bookings_customer_phone', ['customerPhone'])
@Index('IDX_bookings_customer_email', ['customerEmail'])
@Exclusion(
  'EX_bookings_no_overlap',
  `USING gist ((COALESCE("staff_member_id", "service_id")) WITH =, tstzrange("start_time", "end_time") WITH &&) WHERE ("status" IN ('pending', 'confirmed'))`,
)
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Solo en reservas viejas, hechas con cuenta. Hoy se reserva con nombre y celular. */
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  /** La apartó el negocio a mano para alguien que llamó o llegó. */
  @Column({ name: 'by_business', default: false })
  byBusiness: boolean;

  /** Null en las reservas de antes de anotarlo. */
  @Column({ type: 'enum', enum: BookingSource, nullable: true })
  source: BookingSource | null;

  @Column({ name: 'customer_name', type: 'varchar', nullable: true })
  customerName: string | null;

  @Column({ name: 'customer_phone', type: 'varchar', nullable: true })
  customerPhone: string | null;

  /** A dónde le llegan los avisos y el código. Null en las viejas y en las que anota el negocio. */
  @Column({ name: 'customer_email', type: 'varchar', nullable: true })
  customerEmail: string | null;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => Business)
  @JoinColumn({ name: 'business_id' })
  business: Business;

  @Column({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @ManyToOne(() => Service)
  @JoinColumn({ name: 'service_id' })
  service: Service;

  /** Quien atiende. Null en canchas; siempre puesto en barberías. */
  @Column({ name: 'staff_member_id', type: 'uuid', nullable: true })
  staffMemberId: string | null;

  @ManyToOne(() => StaffMember, { nullable: true })
  @JoinColumn({ name: 'staff_member_id' })
  staffMember: StaffMember | null;

  /** Las reservas de una misma hora fija, cada semana; null si es suelta. */
  @Column({ name: 'series_id', type: 'uuid', nullable: true })
  seriesId: string | null;

  @Column({ name: 'start_time', type: 'timestamptz' })
  startTime: Date;

  @Column({ name: 'end_time', type: 'timestamptz' })
  endTime: Date;

  @Column({ type: 'enum', enum: BookingStatus, default: BookingStatus.PENDING })
  status: BookingStatus;

  @Column({ name: 'total_cents', type: 'int' })
  totalCents: number;

  @Column({ name: 'deposit_cents', type: 'int' })
  depositCents: number;

  /** Hasta cuándo se guarda la hora sin que entre el anticipo; null si no vence. */
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  /** De cuando el cliente avisaba que ya había pagado. Ya no se llena. */
  @Column({
    name: 'payment_reported_at',
    type: 'timestamptz',
    nullable: true,
  })
  paymentReportedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({
    name: 'cancellation_reason',
    type: 'enum',
    enum: CancellationReason,
    nullable: true,
  })
  cancellationReason: CancellationReason | null;

  @Column({ name: 'no_show_at', type: 'timestamptz', nullable: true })
  noShowAt: Date | null;
}
