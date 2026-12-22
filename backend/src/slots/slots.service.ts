import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  EntityManager,
  LessThan,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { APP_UTC_OFFSET } from '../common/constants';
import { BusinessesService } from '../businesses/businesses.service';
import { BusinessStatus } from '../businesses/entities/business.entity';
import { Service } from '../services/entities/service.entity';
import {
  AvailabilitySlot,
  SlotStatus,
} from './entities/availability-slot.entity';
import { CreateSlotDto } from './dto/create-slot.dto';
import { CreateSlotsBulkDto } from './dto/create-slots-bulk.dto';
import { UpdateSlotDto } from './dto/update-slot.dto';
import { ListSlotsQueryDto } from './dto/list-slots-query.dto';
import { lockSlot } from './slot-occupancy';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MAX_BULK_DAYS = 92;
const FAR_FUTURE = new Date('9999-12-31T00:00:00Z');

@Injectable()
export class SlotsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(AvailabilitySlot)
    private readonly slotsRepository: Repository<AvailabilitySlot>,
    private readonly businessesService: BusinessesService,
  ) {}

  async create(ownerId: string, dto: CreateSlotDto): Promise<AvailabilitySlot> {
    await this.businessesService.findOneOwned(dto.businessId, ownerId);

    return this.dataSource.transaction(async (manager) => {
      const service = await this.lockService(
        manager,
        dto.serviceId,
        dto.businessId,
      );
      const startTime = new Date(dto.startTime);
      const endTime = new Date(dto.endTime);
      this.assertValidRange(startTime, endTime, service);
      await this.assertNoOverlap(manager, service.id, startTime, endTime);

      return manager.save(
        manager.create(AvailabilitySlot, {
          businessId: dto.businessId,
          serviceId: service.id,
          staffMemberId: null,
          startTime,
          endTime,
          capacity: dto.capacity ?? 1,
          status: SlotStatus.AVAILABLE,
          bookedCount: 0,
        }),
      );
    });
  }

  /** Crea los horarios que quepan entre apertura y cierre; omite pasados y cruzados. */
  async createBulk(
    ownerId: string,
    dto: CreateSlotsBulkDto,
  ): Promise<{ created: number; skipped: number }> {
    await this.businessesService.findOneOwned(dto.businessId, ownerId);

    const firstDay = Date.parse(`${dto.fromDate}T00:00:00Z`);
    const lastDay = Date.parse(`${dto.toDate}T00:00:00Z`);
    if (Number.isNaN(firstDay) || Number.isNaN(lastDay)) {
      throw new BadRequestException('Las fechas no son válidas');
    }
    if (lastDay < firstDay) {
      throw new BadRequestException(
        'La fecha final debe ser posterior a la inicial',
      );
    }
    if (lastDay - firstDay >= MAX_BULK_DAYS * DAY_MS) {
      throw new BadRequestException(
        `Puedes crear máximo ${MAX_BULK_DAYS} días a la vez`,
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const service = await this.lockService(
        manager,
        dto.serviceId,
        dto.businessId,
      );
      const durationMs = service.durationMinutes * MINUTE_MS;
      const now = Date.now();

      const existing = await manager.find(AvailabilitySlot, {
        where: {
          serviceId: service.id,
          startTime: Between(
            new Date(firstDay - 2 * DAY_MS),
            new Date(lastDay + 3 * DAY_MS),
          ),
        },
      });
      const taken = existing.map((slot) => [
        slot.startTime.getTime(),
        slot.endTime.getTime(),
      ]);
      const rows: AvailabilitySlot[] = [];
      let skipped = 0;

      for (let day = firstDay; day <= lastDay; day += DAY_MS) {
        const date = new Date(day);
        if (!dto.weekdays.includes(date.getUTCDay())) continue;

        const isoDay = date.toISOString().slice(0, 10);
        const open = Date.parse(
          `${isoDay}T${dto.openTime}:00${APP_UTC_OFFSET}`,
        );
        let close = Date.parse(
          `${isoDay}T${dto.closeTime}:00${APP_UTC_OFFSET}`,
        );
        if (close <= open) close += DAY_MS;

        for (
          let start = open;
          start + durationMs <= close;
          start += durationMs
        ) {
          const end = start + durationMs;
          if (
            start <= now ||
            taken.some(([from, to]) => from < end && to > start)
          ) {
            skipped += 1;
            continue;
          }
          taken.push([start, end]);
          rows.push(
            manager.create(AvailabilitySlot, {
              businessId: dto.businessId,
              serviceId: service.id,
              staffMemberId: null,
              startTime: new Date(start),
              endTime: new Date(end),
              capacity: 1,
              status: SlotStatus.AVAILABLE,
              bookedCount: 0,
            }),
          );
        }
      }

      if (rows.length === 0 && skipped === 0) {
        throw new BadRequestException(
          'Ningún horario cabe en ese rango de días y horas',
        );
      }
      await manager.save(rows, { chunk: 200 });
      return { created: rows.length, skipped };
    });
  }

  /** Horarios que un cliente puede reservar: futuros, con cupo y de un negocio publicado. */
  findAvailableByBusiness(
    businessId: string,
    query: ListSlotsQueryDto,
  ): Promise<AvailabilitySlot[]> {
    const now = new Date();
    const from = query.from ? new Date(query.from) : now;

    return this.slotsRepository.find({
      where: {
        businessId,
        business: { status: BusinessStatus.ACTIVE },
        status: SlotStatus.AVAILABLE,
        startTime: Between(
          from > now ? from : now,
          query.to ? new Date(query.to) : FAR_FUTURE,
        ),
      },
      order: { startTime: 'ASC' },
    });
  }

  async findAllByBusiness(
    businessId: string,
    ownerId: string,
  ): Promise<AvailabilitySlot[]> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    return this.slotsRepository.find({
      where: { businessId },
      order: { startTime: 'ASC' },
    });
  }

  async update(
    id: string,
    ownerId: string,
    dto: UpdateSlotDto,
  ): Promise<AvailabilitySlot> {
    const { businessId, serviceId } = await this.findOneOwned(id, ownerId);

    return this.dataSource.transaction(async (manager) => {
      const service = await this.lockService(manager, serviceId, businessId);
      const slot = await this.lockEditable(manager, id, 'editar');

      if (dto.startTime || dto.endTime) {
        const startTime = dto.startTime
          ? new Date(dto.startTime)
          : slot.startTime;
        const endTime = dto.endTime ? new Date(dto.endTime) : slot.endTime;
        this.assertValidRange(startTime, endTime, service);
        await this.assertNoOverlap(
          manager,
          service.id,
          startTime,
          endTime,
          slot.id,
        );
        slot.startTime = startTime;
        slot.endTime = endTime;
      }
      if (dto.capacity !== undefined) {
        slot.capacity = dto.capacity;
      }
      return manager.save(slot);
    });
  }

  async block(id: string, ownerId: string): Promise<AvailabilitySlot> {
    await this.findOneOwned(id, ownerId);
    return this.dataSource.transaction(async (manager) => {
      const slot = await this.lockEditable(manager, id, 'bloquear');
      slot.status = SlotStatus.BLOCKED;
      return manager.save(slot);
    });
  }

  async unblock(id: string, ownerId: string): Promise<AvailabilitySlot> {
    await this.findOneOwned(id, ownerId);
    return this.dataSource.transaction(async (manager) => {
      const slot = await lockSlot(manager, id);
      if (slot?.status !== SlotStatus.BLOCKED) {
        throw new ConflictException(
          'Solo se pueden desbloquear horarios bloqueados',
        );
      }
      slot.status = SlotStatus.AVAILABLE;
      return manager.save(slot);
    });
  }

  async remove(id: string, ownerId: string): Promise<void> {
    await this.findOneOwned(id, ownerId);
    await this.dataSource.transaction(async (manager) => {
      const slot = await this.lockEditable(manager, id, 'eliminar');
      await manager.softRemove(slot);
    });
  }

  private async findOneOwned(
    id: string,
    ownerId: string,
  ): Promise<AvailabilitySlot> {
    const slot = await this.slotsRepository.findOne({ where: { id } });
    if (!slot) {
      throw new NotFoundException('Horario no encontrado');
    }
    await this.businessesService.findOneOwned(slot.businessId, ownerId);
    return slot;
  }

  /** Relee el horario bloqueado: pudo reservarse entre la consulta y el cambio. */
  private async lockEditable(
    manager: EntityManager,
    id: string,
    action: string,
  ): Promise<AvailabilitySlot> {
    const slot = await lockSlot(manager, id);
    if (!slot) {
      throw new NotFoundException('Horario no encontrado');
    }
    if (slot.status !== SlotStatus.AVAILABLE || slot.bookedCount > 0) {
      throw new ConflictException(
        `Solo se pueden ${action} horarios disponibles y sin reservas`,
      );
    }
    return slot;
  }

  /** Bloquear el servicio serializa la creación de horarios y evita cruces simultáneos. */
  private async lockService(
    manager: EntityManager,
    id: string,
    businessId: string,
  ): Promise<Service> {
    const service = await manager.findOne(Service, {
      where: { id, businessId, isActive: true },
      lock: { mode: 'for_no_key_update' },
    });
    if (!service) {
      throw new NotFoundException('Servicio no encontrado para este negocio');
    }
    return service;
  }

  private assertValidRange(
    startTime: Date,
    endTime: Date,
    service: Service,
  ): void {
    if (endTime <= startTime) {
      throw new BadRequestException(
        'La hora de fin debe ser posterior a la de inicio',
      );
    }
    if (startTime <= new Date()) {
      throw new BadRequestException('No se pueden crear horarios en el pasado');
    }
    // El precio es por servicio, así que el horario debe durar lo mismo.
    if (
      endTime.getTime() - startTime.getTime() !==
      service.durationMinutes * MINUTE_MS
    ) {
      throw new BadRequestException(
        `El horario debe durar ${service.durationMinutes} minutos, igual que el servicio`,
      );
    }
  }

  private async assertNoOverlap(
    manager: EntityManager,
    serviceId: string,
    startTime: Date,
    endTime: Date,
    excludeId?: string,
  ): Promise<void> {
    const overlaps = await manager.exists(AvailabilitySlot, {
      where: {
        serviceId,
        startTime: LessThan(endTime),
        endTime: MoreThan(startTime),
        ...(excludeId ? { id: Not(excludeId) } : {}),
      },
    });
    if (overlaps) {
      throw new ConflictException(
        'Ya existe un horario de este servicio que se cruza con ese',
      );
    }
  }
}
