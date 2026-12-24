import { Column, Entity, Index } from 'typeorm';
import { OneTimeCode } from './one-time-code.entity';

/** Para comprobar el correo de quien reserva. */
@Entity('email_codes')
@Index('IDX_email_codes_email_created', ['recipient', 'createdAt'])
export class EmailCode extends OneTimeCode {
  @Column({ name: 'email', type: 'varchar' })
  recipient: string;
}
