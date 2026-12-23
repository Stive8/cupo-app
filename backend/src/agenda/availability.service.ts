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
import { addDays, atMinute, overlaps } from '../common/time';
import { Service } from '../services/entities/service.entity';
import { Closure } from './entities/closure.entity';
import { Turn, turnsOfDay } from './turns';

export interface Range {
  startTime: Date;
  endTime: Date;
}

export type TurnStatus = 'free' | 'past' | 'closed';

export interface ServiceTurns {
  service: Service;
  /** Turnos sin reserva; los que ya tienen reserva no aparecen. */
  turns: (Turn & { status: TurnStatus })[];
}

const BUSY = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
];
const EXCLUSION_VIOLATION = '23P01';

function byService<T extends { serviceId: string }>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    groups.set(item.serviceId, [...(groups.get(item.serviceId) ?? []), item]);
  }
  return groups;
}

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
    exceptBookingId?: string,
  ): Promise<ServiceTurns[]> {
    const services = await this.dataSource.manager.find(Service, {
      where: { businessId: business.id, isActive: true },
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
    const range = {
      businessId: In(offers.map(({ business }) => business.id)),
      startTime: LessThan(atMinute(addDays(from, days), 0)),
      endTime: MoreThan(atMinute(from, 0)),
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
    const taken = byService(bookings);
    const closed = byService(closures);

    const now = new Date();
    const allDays = Array.from({ length: days }, (_, i) => addDays(from, i));
    return offers.flatMap(({ business, services }) =>
      services.map((service) => ({
        service,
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
      })),
    );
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

  /** Requiere la cancha bloqueada con `lockService`. */
  async isFree(
    manager: EntityManager,
    serviceId: string,
    range: Range,
    exceptBookingId?: string,
  ): Promise<boolean> {
    const where = {
      serviceId,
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
