import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum UserRole {
  CUSTOMER = 'customer',
  BUSINESS_OWNER = 'business_owner',
  /** Encargado: maneja la agenda de un negocio ajeno, sin ver sus cuentas. */
  BUSINESS_STAFF = 'business_staff',
  ADMIN = 'admin',
}

@Entity('users')
@Index('UQ_users_booking_email', ['bookingEmail'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
@Index('UQ_users_verified_phone', ['phone'], {
  unique: true,
  where: '"phone_verified_at" IS NOT NULL AND "deleted_at" IS NULL',
})
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Null en quien entra con su celular, igual que la contraseña. */
  @Column({ type: 'varchar', unique: true, nullable: true })
  email: string | null;

  @Column({ name: 'password_hash', type: 'varchar', nullable: true })
  passwordHash: string | null;

  @Column({
    name: 'password_changed_at',
    type: 'timestamptz',
    nullable: true,
  })
  passwordChangedAt: Date | null;

  @Column({ name: 'full_name' })
  fullName: string;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  /** Cuándo se comprobó con un código que el celular es suyo. */
  @Column({ name: 'phone_verified_at', type: 'timestamptz', nullable: true })
  phoneVerifiedAt: Date | null;

  /** Correo con el que reserva, comprobado con un código. No sirve para entrar a un negocio. */
  @Column({ name: 'booking_email', type: 'varchar', nullable: true })
  bookingEmail: string | null;

  @Column({ type: 'enum', enum: UserRole })
  role: UserRole;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
