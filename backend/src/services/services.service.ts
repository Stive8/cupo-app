import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { rulesOf } from '../businesses/verticals';
import { ServicePhoto } from './entities/service-photo.entity';
import { Service } from './entities/service.entity';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

/** Se mira el contenido, no la extensión: el tipo que manda el navegador no es confiable. */
function detectImageType(content: Buffer): string | null {
  if (content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return 'image/jpeg';
  }
  if (content.subarray(0, 8).toString('latin1') === '\x89PNG\r\n\x1a\n') {
    return 'image/png';
  }
  if (
    content.subarray(0, 4).toString('latin1') === 'RIFF' &&
    content.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

@Injectable()
export class ServicesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Service)
    private readonly servicesRepository: Repository<Service>,
    private readonly businessesService: BusinessesService,
  ) {}

  async create(userId: string, dto: CreateServiceDto): Promise<Service> {
    await this.businessesService.findOneManaged(dto.businessId, userId);
    const service = this.servicesRepository.create(dto);
    return this.servicesRepository.save(service);
  }

  findAllByBusiness(businessId: string): Promise<Service[]> {
    return this.servicesRepository.find({
      where: { businessId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  private async findOneManaged(id: string, userId: string): Promise<Service> {
    const service = await this.servicesRepository.findOne({ where: { id } });
    if (!service) {
      throw new NotFoundException('Servicio no encontrado');
    }
    await this.businessesService.findOneManaged(service.businessId, userId);
    return service;
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateServiceDto,
  ): Promise<Service> {
    await this.findOneManaged(id, userId);
    // Solo cambia los turnos libres: cada reserva guarda su hora y su precio.
    return this.dataSource.transaction(async (manager) => {
      const service = await this.lockService(manager, id);
      Object.assign(service, dto);
      return manager.save(service);
    });
  }

  async remove(id: string, userId: string): Promise<void> {
    const { businessId } = await this.findOneManaged(id, userId);
    await this.dataSource.transaction(async (manager) => {
      const service = await this.lockService(manager, id);
      const hasBookings = await manager.exists(Booking, {
        where: {
          serviceId: id,
          status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        },
      });
      if (hasBookings) {
        const business = await this.businessesService.findById(
          businessId,
          manager,
        );
        throw new ConflictException(
          rulesOf(business).hasStaff
            ? 'Este servicio tiene citas. Cancélalas antes de quitarlo'
            : 'Esta cancha tiene reservas. Cancélalas antes de quitarla',
        );
      }
      await manager.softRemove(service);
    });
  }

  async setPhoto(
    id: string,
    userId: string,
    content: Buffer,
  ): Promise<Service> {
    const service = await this.findOneManaged(id, userId);
    const mimeType = detectImageType(content);
    if (!mimeType) {
      throw new BadRequestException('La foto debe ser JPG, PNG o WebP');
    }
    service.photoUpdatedAt = new Date();
    return this.dataSource.transaction(async (manager) => {
      await manager.save(ServicePhoto, { serviceId: id, mimeType, content });
      return manager.save(service);
    });
  }

  async getPhoto(id: string): Promise<ServicePhoto> {
    const photo = await this.dataSource.manager.findOne(ServicePhoto, {
      where: { serviceId: id },
    });
    if (!photo) {
      throw new NotFoundException('Este servicio no tiene foto');
    }
    return photo;
  }

  private async lockService(
    manager: EntityManager,
    id: string,
  ): Promise<Service> {
    const service = await manager.findOne(Service, {
      where: { id },
      lock: { mode: 'for_no_key_update' },
    });
    if (!service) {
      throw new NotFoundException('Servicio no encontrado');
    }
    return service;
  }
}
