import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Business } from './business.entity';

/** Quien atiende. En barberías cada barbero tiene su agenda; en canchas no se usa. */
@Entity('staff_members')
export class StaffMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => Business)
  @JoinColumn({ name: 'business_id' })
  business: Business;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  role: string | null;

  /** Servicios que hace. Null: todos, también los que se agreguen después. */
  @Column({
    name: 'service_ids',
    type: 'uuid',
    array: true,
    nullable: true,
  })
  serviceIds: string[] | null;

  /** Días de la semana en que no trabaja: 0 = domingo … 6 = sábado. */
  @Column({ name: 'days_off', type: 'int', array: true, default: '{}' })
  daysOff: number[];

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  /**
   * Parte de cada servicio que le toca, de 0 a 100; null si no se ha puesto. No
   * sale en las consultas: solo la ve el dueño.
   */
  @Column({
    name: 'share_percentage',
    type: 'int',
    nullable: true,
    select: false,
  })
  sharePercentage?: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
