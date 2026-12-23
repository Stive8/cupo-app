import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  LessThan,
  MoreThan,
  Not,
  QueryFailedError,
} from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { Business } from '../businesses/entities/business.entity';
import { StaffMember } from '../businesses/entities/staff-member.entity';
import { rulesOf } from '../businesses/verticals';
import {
  addDays,
  atMinute,
  LATEST_CLOSE,
  overlaps,
  Range,
} from '../common/time';
import { Service } from '../services/entities/service.entity';
import { Closure } from './entities/closure.entity';
import { appointmentsOfDay, Turn, turnsOfDay } from './turns';

export type TurnStatus = 'free' | 'past' | 'closed';

export interface ServiceTurns {
  service: Service;
  /** Quien atiende; null en canchas. */
  staffMember: StaffMember | null;
  /** Turnos sin reserva; los que ya tienen reserva no aparecen. */
  turns: (Turn & { status: TurnStatus })[];
}

/** Lo que se ocupa con una reserva: la persona que atiende o, sin ella, la cancha. */
export type Resource = { staffMemberId: string } | { serviceId: string };

type OnResource = { serviceId: string | null; staffMemberId: string | null };

export const resourceOf = ({
  serviceId,
  staffMemberId,
}: {
  serviceId: string;
  staffMemberId: string | null;
}): Resource => (staffMemberId ? { staffMemberId } : { serviceId });

export const BUSY = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
];
const EXCLUSION_VIOLATION = '23P01';

export function byResource<T extends OnResource>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = (item.staffMemberId ?? item.serviceId)!;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

export const doesService = (
  { serviceIds }: Pick<StaffMember, 'serviceIds'>,
  serviceId: string,
): boolean => !serviceIds || serviceIds.includes(serviceId);

const crosses = (items: Range[] | undefined, turn: Range): boolean =>
  !!items?.some((item) => overlaps(item, turn));

/** Dice qué ratos están libres. Los turnos se calculan, no se guardan. */
@Injectable()
export class AvailabilityService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async turnsBetween(
    business: Business,
    from: string,
    days: number,
    options: { serviceId?: string; exceptBookingId?: string } = {},
  ): Promise<ServiceTurns[]> {
    const { serviceId, exceptBookingId } = options;
    const services = await this.dataSource.manager.find(Service, {
      where: {
        businessId: business.id,
        isActive: true,
        ...(serviceId && { id: serviceId }),
      },
      order: { name: 'ASC' },
    });
    return this.turnsOf([{ business, services }], from, days, exceptBookingId);
  }

  /** Lo mismo para varios negocios a la vez, sin consultar uno por uno. */
  async turnsOf(
    offers: { business: Business; services: Service[] }[],
    from: string,
    days: number,
    exceptBookingId?: string,
  ): Promise<ServiceTurns[]> {
    const { manager } = this.dataSource;
    const [{ taken, closed }, staff] = await Promise.all([
      this.findBusy(
        offers.map(({ business }) => business.id),
        {
          startTime: atMinute(from, 0),
          // La última jornada puede cerrar después de medianoche.
          endTime: atMinute(addDays(from, days - 1), LATEST_CLOSE),
        },
        exceptBookingId,
      ),
      manager.find(StaffMember, {
        where: {
          businessId: In(
            offers
              .filter(({ business }) => rulesOf(business).hasStaff)
              .map(({ business }) => business.id),
          ),
        },
        order: { createdAt: 'ASC', name: 'ASC' },
      }),
    ]);

    const now = new Date();
    const allDays = Array.from({ length: days }, (_, i) => addDays(from, i));

    const ofStaff = (
      business: Business,
      service: Service,
      staffMember: StaffMember,
    ): ServiceTurns => {
      const busy = [
        ...(taken.get(staffMember.id) ?? []),
        ...(closed.get(staffMember.id) ?? []),
      ];
      return {
        service,
        staffMember,
        turns: allDays
          .flatMap((day) =>
            appointmentsOfDay(business, service, staffMember, day, busy),
          )
          .map((turn) => ({
            ...turn,
            status: turn.endTime <= now ? 'past' : 'free',
          })),
      };
    };

    const ofService = (business: Business, service: Service): ServiceTurns => ({
      service,
      staffMember: null,
      turns: allDays
        .flatMap((day) => turnsOfDay(business, service, day))
        .filter((turn) => !crosses(taken.get(service.id), turn))
        .map((turn) => ({
          ...turn,
          status: crosses(closed.get(service.id), turn)
            ? 'closed'
            : turn.endTime <= now
              ? 'past'
              : 'free',
        })),
    });

    return offers.flatMap(({ business, services }) =>
      services.flatMap((service) =>
        rulesOf(business).hasStaff
          ? staff
              .filter(
                (member) =>
                  member.businessId === business.id &&
                  doesService(member, service.id),
              )
              .map((member) => ofStaff(business, service, member))
          : [ofService(business, service)],
      ),
    );
  }

  /** Reservas y cierres de ese rato, agrupados por cancha o por quien atiende. */
  async findBusy(
    businessIds: string[],
    { startTime, endTime }: Range,
    exceptBookingId?: string,
  ) {
    const { manager } = this.dataSource;
    const range = {
      businessId: In(businessIds),
      startTime: LessThan(endTime),
      endTime: MoreThan(startTime),
    };
    const [bookings, closures] = await Promise.all([
      manager.find(Booking, {
        where: {
          ...range,
          status: In(BUSY),
          ...(exceptBookingId && { id: Not(exceptBookingId) }),
        },
      }),
      manager.find(Closure, { where: range }),
    ]);
    return { taken: byResource(bookings), closed: byResource(closures) };
  }

  /** Bloquear la cancha pone en fila las reservas y cierres simultáneos. */
  async lockService(manager: EntityManager, id: string): Promise<Service> {
    const service = await manager.findOne(Service, {
      where: { id, isActive: true },
      lock: { mode: 'for_no_key_update' },
    });
    if (!service) {
      throw new NotFoundException('Cancha no encontrada');
    }
    return service;
  }

  /**
   * Donde la agenda es de cada persona, el servicio solo se bloquea para que no
   * lo quiten a mitad de camino: varias citas del mismo servicio no se estorban.
   */
  async lockStaffService(
    manager: EntityManager,
    businessId: string,
    id: string,
  ): Promise<Service> {
    const service = await manager.findOne(Service, {
      where: { id, businessId, isActive: true },
      lock: { mode: 'pessimistic_read' },
    });
    if (!service) {
      throw new NotFoundException('Servicio no encontrado');
    }
    return service;
  }

  /**
   * Bloquea a quienes atienden, todos o uno. Siempre en el mismo orden, para que
   * dos reservas a la vez no se interbloqueen.
   */
  async lockStaff(
    manager: EntityManager,
    businessId: string,
    id?: string,
  ): Promise<StaffMember[]> {
    const staff = await manager.find(StaffMember, {
      where: { businessId, ...(id && { id }) },
      order: { id: 'ASC' },
      lock: { mode: 'for_no_key_update' },
    });
    if (staff.length === 0) {
      throw new NotFoundException('No encontramos a esa persona en el equipo');
    }
    return staff;
  }

  /** Requiere bloqueada la cancha, o la persona que atiende. */
  async isFree(
    manager: EntityManager,
    resource: Resource,
    range: Range,
    exceptBookingId?: string,
  ): Promise<boolean> {
    const where = {
      ...resource,
      startTime: LessThan(range.endTime),
      endTime: MoreThan(range.startTime),
    };
    const [booked, closed] = [
      await manager.exists(Booking, {
        where: {
          ...where,
          status: In(BUSY),
          ...(exceptBookingId && { id: Not(exceptBookingId) }),
        },
      }),
      await manager.exists(Closure, { where }),
    ];
    return !booked && !closed;
  }

  /** Guarda la reserva; si la base de datos detecta un cruce, responde 409. */
  async saveBooking(
    manager: EntityManager,
    booking: Booking,
  ): Promise<Booking> {
    try {
      return await manager.save(booking);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === EXCLUSION_VIOLATION
      ) {
        throw new ConflictException('Esta hora ya no está disponible');
      }
      throw error;
    }
  }
}
