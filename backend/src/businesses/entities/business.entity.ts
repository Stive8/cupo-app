import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum BusinessVertical {
  SPORTS_FIELD = 'sports_field',
  BARBERSHOP = 'barbershop',
  BEAUTY_CENTER = 'beauty_center',
  PROFESSIONAL = 'professional',
}

export enum BusinessStatus {
  /** Reservanza lo está revisando: usa su agenda, pero nadie más lo ve. */
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
}

/**
 * Minutos desde la medianoche; null si ese día no abre. Un cierre de más de 1440
 * es después de medianoche: la noche del viernes sigue siendo del viernes.
 */
export type DayHours = { open: number; close: number } | null;

/** A dónde le pagan el anticipo, sin pasar por Reservanza. Trae al menos uno de los dos. */
export interface DirectPayment {
  /** A nombre de quién está la cuenta, para que quien paga lo compruebe. */
  holder: string;
  nequi: string | null;
  /** Llave de Bre-B. */
  breb: string | null;
}

@Entity('businesses')
export class Business {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: BusinessVertical })
  vertical: BusinessVertical;

  @Column({ type: 'varchar', nullable: true })
  description: string | null;

  @Column()
  address: string;

  /** Celular al que escribe quien reservó. Es público. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column()
  city: string;

  /** Código DANE del municipio. Null solo en negocios anteriores a la lista. */
  @Column({ name: 'city_code', type: 'varchar', length: 5, nullable: true })
  cityCode: string | null;

  /** Horario semanal: siete posiciones, 0 = domingo … 6 = sábado. */
  @Column({ name: 'opening_hours', type: 'jsonb' })
  openingHours: DayHours[];

  /** Si los festivos tienen su propio horario; si no, abren como cualquier día. */
  @Column({ name: 'has_holiday_hours', default: false })
  hasHolidayHours: boolean;

  /** Horario de los festivos; null si no abre. Solo cuenta con `hasHolidayHours`. */
  @Column({ name: 'holiday_hours', type: 'jsonb', nullable: true })
  holidayHours: DayHours;

  /** Minuto del día desde el que se cobra precio de noche; null si es igual todo el día. */
  @Column({ name: 'night_starts_at', type: 'int', nullable: true })
  nightStartsAt: number | null;

  @Column({ type: 'float', nullable: true })
  lat: number | null;

  @Column({ type: 'float', nullable: true })
  lng: number | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({
    type: 'enum',
    enum: BusinessStatus,
    default: BusinessStatus.PENDING,
  })
  status: BusinessStatus;

  /** Cuándo comprobó Reservanza que existe; null si nadie lo ha revisado. */
  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  /** Qué le falta para aprobarlo, o por qué se suspendió. Solo lo ve su equipo. */
  @Column({
    name: 'review_note',
    type: 'varchar',
    length: 300,
    nullable: true,
    select: false,
  })
  reviewNote?: string | null;

  @Column({ name: 'deposit_percentage', type: 'int', default: 30 })
  depositPercentage: number;

  /**
   * Null si no recibe el anticipo directo. No sale en las consultas: solo lo ven
   * el dueño y quien tiene que pagar.
   */
  @Column({
    name: 'direct_payment',
    type: 'jsonb',
    nullable: true,
    select: false,
  })
  directPayment?: DirectPayment | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
