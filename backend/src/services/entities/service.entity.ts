import {
  Column,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Business } from '../../businesses/entities/business.entity';

@Entity('services')
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => Business)
  @JoinColumn({ name: 'business_id' })
  business: Business;

  @Column()
  name: string;

  /** Tipo dentro del vertical; en canchas, el deporte ('football_5', 'padel'…). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  kind: string | null;

  @Column({ name: 'duration_minutes', type: 'int' })
  durationMinutes: number;

  @Column({ name: 'price_cents', type: 'int' })
  priceCents: number;

  /** Precio por turno desde `businesses.night_starts_at`. */
  @Column({ name: 'night_price_cents', type: 'int', nullable: true })
  nightPriceCents: number | null;

  /** Precio de sábados, domingos y festivos; null si es el mismo de siempre. */
  @Column({ name: 'weekend_price_cents', type: 'int', nullable: true })
  weekendPriceCents: number | null;

  @Column({ name: 'weekend_night_price_cents', type: 'int', nullable: true })
  weekendNightPriceCents: number | null;

  /** Cambia con cada foto; null si no tiene. */
  @Column({ name: 'photo_updated_at', type: 'timestamptz', nullable: true })
  photoUpdatedAt: Date | null;

  @Column({ type: 'varchar', length: 3, default: 'COP' })
  currency: string;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
