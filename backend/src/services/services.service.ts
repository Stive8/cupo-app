import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThan, Repository } from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { AvailabilitySlot } from '../slots/entities/availability-slot.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { Service } from './entities/service.entity';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

@Injectable()
export class ServicesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Service)
    private readonly servicesRepository: Repository<Service>,
    private readonly businessesService: BusinessesService,
  ) {}

  async create(ownerId: string, dto: CreateServiceDto): Promise<Service> {
    await this.businessesService.findOneOwned(dto.businessId, ownerId);
    const service = this.servicesRepository.create(dto);
    return this.servicesRepository.save(service);
  }

  findAllByBusiness(businessId: string): Promise<Service[]> {
    return this.servicesRepository.find({
      where: { businessId, isActive: true },
    });
  }

  private async findOneOwned(id: string, ownerId: string): Promise<Service> {
    const service = await this.servicesRepository.findOne({ where: { id } });
    if (!service) {
      throw new NotFoundException('Servicio no encontrado');
    }
    await this.businessesService.findOneOwned(service.businessId, ownerId);
    return service;
  }

  async update(
    id: string,
    ownerId: string,
    dto: UpdateServiceDto,
  ): Promise<Service> {
    await this.findOneOwned(id, ownerId);
    return this.dataSource.transaction(async (manager) => {
      const service = await this.lockService(manager, id);
      if (
        dto.durationMinutes !== undefined &&
        dto.durationMinutes !== service.durationMinutes
      ) {
        const hasSlots = await manager.exists(AvailabilitySlot, {
          where: { serviceId: id, startTime: MoreThan(new Date()) },
        });
        if (hasSlots) {
          throw new ConflictException(
            'Elimina los horarios futuros de este servicio antes de cambiar su duración',
          );
        }
      }
      Object.assign(service, dto);
      return manager.save(service);
    });
  }

  async remove(id: string, ownerId: string): Promise<void> {
    await this.findOneOwned(id, ownerId);
    await this.dataSource.transaction(async (manager) => {
      const service = await this.lockService(manager, id);
      // Bloquear los horarios evita que entre una reserva mientras se elimina.
      const slots = await manager.find(AvailabilitySlot, {
        where: { serviceId: id, startTime: MoreThan(new Date()) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const hasBookings = await manager.exists(Booking, {
        where: {
          serviceId: id,
          status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        },
      });
      if (hasBookings) {
        throw new ConflictException(
          'No puedes eliminar un servicio con reservas activas',
        );
      }
      await manager.softRemove(slots);
      await manager.softRemove(service);
    });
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
