import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThan, Raw, Repository } from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { Service } from '../services/entities/service.entity';
import { AvailabilitySlot } from '../slots/entities/availability-slot.entity';
import {
  Business,
  BusinessStatus,
  BusinessVertical,
} from './entities/business.entity';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';

const ACCENTS_FROM = 'áéíóúüñ';
const ACCENTS_TO = 'aeiouun';

/** Negocio con sus servicios, para pintar el listado con una sola consulta. */
export type BusinessWithServices = Business & { services: Service[] };

@Injectable()
export class BusinessesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Business)
    private readonly businessesRepository: Repository<Business>,
  ) {}

  create(ownerId: string, dto: CreateBusinessDto): Promise<Business> {
    const business = this.businessesRepository.create({
      ...dto,
      ownerId,
      vertical: BusinessVertical.SPORTS_FIELD,
      status: BusinessStatus.PENDING,
    });
    return this.businessesRepository.save(business);
  }

  findAllByOwner(ownerId: string): Promise<Business[]> {
    return this.businessesRepository.find({ where: { ownerId } });
  }

  /** Busca por ciudad sin distinguir mayúsculas ni tildes ("bogota" encuentra "Bogotá D.C."). */
  async findAllPublic(city?: string): Promise<BusinessWithServices[]> {
    const term = city?.trim().replace(/[\\%_]/g, '\\$&');
    const businesses = await this.businessesRepository.find({
      where: {
        status: BusinessStatus.ACTIVE,
        ...(term
          ? {
              city: Raw(
                (column) =>
                  `translate(lower(${column}), :from, :to) LIKE translate(lower(:term), :from, :to)`,
                { from: ACCENTS_FROM, to: ACCENTS_TO, term: `%${term}%` },
              ),
            }
          : {}),
      },
      order: { createdAt: 'ASC' },
    });
    const services = businesses.length
      ? await this.dataSource.manager.find(Service, {
          where: {
            businessId: In(businesses.map((b) => b.id)),
            isActive: true,
          },
          order: { priceCents: 'ASC' },
        })
      : [];
    return businesses.map((business) => ({
      ...business,
      services: services.filter(
        (service) => service.businessId === business.id,
      ),
    }));
  }

  async findOnePublic(id: string): Promise<Business> {
    const business = await this.businessesRepository.findOne({
      where: { id, status: BusinessStatus.ACTIVE },
    });
    if (!business) {
      throw new NotFoundException('Negocio no encontrado');
    }
    return business;
  }

  async findById(id: string): Promise<Business> {
    const business = await this.businessesRepository.findOne({ where: { id } });
    if (!business) {
      throw new NotFoundException('Negocio no encontrado');
    }
    return business;
  }

  async findOneOwned(id: string, ownerId: string): Promise<Business> {
    const business = await this.findById(id);
    if (business.ownerId !== ownerId) {
      throw new ForbiddenException('No tienes acceso a este negocio');
    }
    return business;
  }

  async update(
    id: string,
    ownerId: string,
    dto: UpdateBusinessDto,
  ): Promise<Business> {
    const business = await this.findOneOwned(id, ownerId);
    Object.assign(business, dto);
    return this.businessesRepository.save(business);
  }

  async publish(id: string, ownerId: string): Promise<Business> {
    const business = await this.findOneOwned(id, ownerId);
    if (business.status === BusinessStatus.SUSPENDED) {
      throw new ForbiddenException('Este negocio está suspendido');
    }
    const [hasService, hasSlot] = await Promise.all([
      this.dataSource.manager.exists(Service, {
        where: { businessId: id, isActive: true },
      }),
      this.dataSource.manager.exists(AvailabilitySlot, {
        where: { businessId: id, startTime: MoreThan(new Date()) },
      }),
    ]);
    if (!hasService || !hasSlot) {
      throw new BadRequestException(
        'Agrega al menos un servicio y un horario futuro antes de publicar',
      );
    }
    business.status = BusinessStatus.ACTIVE;
    return this.businessesRepository.save(business);
  }

  async remove(id: string, ownerId: string): Promise<void> {
    const business = await this.findOneOwned(id, ownerId);
    await this.dataSource.transaction(async (manager) => {
      // Bloquear los horarios evita que entre una reserva mientras se elimina.
      await manager.find(AvailabilitySlot, {
        where: { businessId: id, startTime: MoreThan(new Date()) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const hasBookings = await manager.exists(Booking, {
        where: {
          businessId: id,
          status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        },
      });
      if (hasBookings) {
        throw new ConflictException(
          'No puedes eliminar un negocio con reservas activas',
        );
      }
      await manager.softRemove(business);
    });
  }
}
