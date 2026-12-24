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
import { Business } from '../../businesses/entities/business.entity';
import { User } from '../../users/entities/user.entity';

export enum PremiumKind {
  /** Los días de prueba, que activa el dueño una sola vez. */
  TRIAL = 'trial',
  PAID = 'paid',
  /** De los primeros negocios de Reservanza. */
  FOUNDER = 'founder',
  COURTESY = 'courtesy',
}

/**
 * Un tiempo de Reservanza Premium. Cada uno empieza donde termina el anterior, así
 * que el negocio es Premium mientras no haya pasado el último `ends_at`.
 */
@Entity('premium_grants')
@Index('IDX_premium_grants_business_end', ['businessId', 'endsAt'])
export class PremiumGrant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => Business)
  @JoinColumn({ name: 'business_id' })
  business: Business;

  @Column({ type: 'enum', enum: PremiumKind })
  kind: PremiumKind;

  @Column({ name: 'starts_at', type: 'timestamptz' })
  startsAt: Date;

  @Column({ name: 'ends_at', type: 'timestamptz' })
  endsAt: Date;

  /** Lo que pagó el negocio; cero si no fue pagado. */
  @Column({ name: 'amount_cents', type: 'int', default: 0 })
  amountCents: number;

  /** Quién lo activó. */
  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** Se activó por error. */
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
