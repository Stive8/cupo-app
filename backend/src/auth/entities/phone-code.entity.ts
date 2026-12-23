import { Column, Entity, Index } from 'typeorm';
import { OneTimeCode } from './one-time-code.entity';

/** Para entrar con el celular. */
@Entity('phone_codes')
@Index('IDX_phone_codes_phone_created', ['recipient', 'createdAt'])
export class PhoneCode extends OneTimeCode {
  @Column({ name: 'phone', type: 'varchar', length: 20 })
  recipient: string;
}
