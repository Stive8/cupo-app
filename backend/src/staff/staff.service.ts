import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { AvailabilityService } from '../agenda/availability.service';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { StaffMember } from '../businesses/entities/staff-member.entity';
import { rulesOf } from '../businesses/verticals';
import { Service } from '../services/entities/service.entity';
import { CreateStaffDto, UpdateStaffDto } from './dto/staff.dto';

export type StaffView = Pick<
  StaffMember,
  'id' | 'name' | 'serviceIds' | 'daysOff'
>;

const asView = ({ id, name, serviceIds, daysOff }: StaffMember): StaffView => ({
  id,
  name,
  serviceIds,
  daysOff,
});

/** Quienes atienden en un negocio. No entran a la app: los maneja el negocio. */
@Injectable()
export class StaffService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly businessesService: BusinessesService,
    private readonly availability: AvailabilityService,
  ) {}

  async findAllByBusiness(businessId: string): Promise<StaffView[]> {
    const staff = await this.dataSource.manager.find(StaffMember, {
      where: { businessId },
      order: { createdAt: 'ASC', name: 'ASC' },
    });
    return staff.map(asView);
  }

  async create(userId: string, dto: CreateStaffDto): Promise<StaffView> {
    const business = await this.businessesService.findOneManaged(
      dto.businessId,
      userId,
    );
    if (!rulesOf(business).hasStaff) {
      throw new BadRequestException(
        'En este negocio la agenda no va por persona',
      );
    }
    const { manager } = this.dataSource;
    await this.assertServices(manager, business.id, dto.serviceIds);
    return asView(await manager.save(manager.create(StaffMember, dto)));
  }

  /** Lo que cambia aplica a las horas libres; las citas hechas no se tocan. */
  async update(
    id: string,
    userId: string,
    dto: UpdateStaffDto,
  ): Promise<StaffView> {
    return this.dataSource.transaction(async (manager) => {
      const member = await this.lockManaged(manager, id, userId);
      await this.assertServices(manager, member.businessId, dto.serviceIds);
      Object.assign(member, dto);
      return asView(await manager.save(member));
    });
  }

  async remove(id: string, userId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const member = await this.lockManaged(manager, id, userId);
      const hasBookings = await manager.exists(Booking, {
        where: {
          staffMemberId: id,
          status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        },
      });
      if (hasBookings) {
        throw new ConflictException(
          `${member.name} tiene citas. Pásalas a otra persona o cancélalas antes de quitarlo de la lista`,
        );
      }
      await manager.softRemove(member);
    });
  }

  private async lockManaged(
    manager: EntityManager,
    id: string,
    userId: string,
  ): Promise<StaffMember> {
    const found = await manager.findOne(StaffMember, { where: { id } });
    if (!found) {
      throw new NotFoundException('No encontramos a esa persona en el equipo');
    }
    await this.businessesService.findOneManaged(
      found.businessId,
      userId,
      manager,
    );
    const [member] = await this.availability.lockStaff(
      manager,
      found.businessId,
      id,
    );
    return member;
  }

  private async assertServices(
    manager: EntityManager,
    businessId: string,
    serviceIds?: string[] | null,
  ): Promise<void> {
    if (!serviceIds) return;
    const known = await manager.count(Service, {
      where: { id: In(serviceIds), businessId },
    });
    if (known !== new Set(serviceIds).size) {
      throw new BadRequestException('Elige servicios de este negocio');
    }
  }
}
