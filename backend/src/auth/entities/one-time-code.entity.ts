import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Código de 6 dígitos que se envía a un celular o un correo. Se guarda su huella, no el código. */
export abstract class OneTimeCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Celular o correo que lo recibe. */
  abstract recipient: string;

  @Column({ name: 'code_hash', type: 'varchar', length: 64 })
  codeHash: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  /** Veces que se escribió mal. */
  @Column({ type: 'int', default: 0 })
  attempts: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** Se marca al usarlo: cada código sirve una vez. */
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
