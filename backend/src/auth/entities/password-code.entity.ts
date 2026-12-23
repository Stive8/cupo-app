import { Column, Entity, Index } from 'typeorm';
import { OneTimeCode } from './one-time-code.entity';

/** Para cambiar una contraseña olvidada. */
@Entity('password_codes')
@Index('IDX_password_codes_email_created', ['recipient', 'createdAt'])
export class PasswordCode extends OneTimeCode {
  @Column({ name: 'email', type: 'varchar' })
  recipient: string;
}
