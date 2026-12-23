import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { Service } from './service.entity';

/** Foto de la cancha, aparte para no cargarla en cada consulta de `services`. */
@Entity('service_photos')
export class ServicePhoto {
  @PrimaryColumn({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @OneToOne(() => Service)
  @JoinColumn({ name: 'service_id' })
  service: Service;

  @Column({ name: 'mime_type', type: 'varchar', length: 20 })
  mimeType: string;

  @Column({ type: 'bytea' })
  content: Buffer;
}
