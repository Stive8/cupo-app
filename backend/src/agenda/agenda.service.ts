import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, LessThan, MoreThan } from 'typeorm';
import { BusinessesService } from '../businesses/businesses.service';
import { DayHours } from '../businesses/entities/business.entity';
import {
  DAY_MINUTES,
  dayOf,
  lastBookableDay,
  MINUTE_MS,
  weekdayOf,
} from '../common/time';
import { Service } from '../services/entities/service.entity';
import {
  AvailabilityService,
  Range,
  ServiceTurns,
} from './availability.service';
import { AvailabilityQueryDto, ClosureDto } from './dto/agenda.dto';
import { Closure } from './entities/closure.entity';
import { Turn } from './turns';

const DEFAULT_DAYS = 7;
const MAX_CLOSURE_DAYS = 31;
const NEXT_FREE_TURNS = 3;

export interface NextFree {
  businessId: string;
  kind: string | null;
  turns: { serviceId: string; startTime: Date }[];
}

export interface DayBoard {
  day: string;
  hours: DayHours;
  services: ServiceTurns[];
}

@Injectable()
export class AgendaService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly businessesService: BusinessesService,
    private readonly availability: AvailabilityService,
  ) {}

  async getDay(
    businessId: string,
    userId: string,
    day: string,
  ): Promise<DayBoard> {
    const business = await this.businessesService.findOneManaged(
      businessId,
      userId,
    );
    return {
      day,
      hours: business.openingHours[weekdayOf(day)],
      services: await this.availability.turnsBetween(business, day, 1),
    };
  }

  /** Turnos que un cliente puede reservar en un negocio publicado. */
  async getFreeTurns(
    businessId: string,
    query: AvailabilityQueryDto,
  ): Promise<{ serviceId: string; turns: Turn[] }[]> {
    const business = await this.businessesService.findOnePublic(businessId);
    const services = await this.availability.turnsBetween(
      business,
      query.from,
      query.days ?? DEFAULT_DAYS,
    );
    const now = new Date();
    const last = lastBookableDay();
    return services.map(({ service, turns }) => ({
      serviceId: service.id,
      turns: turns
        .filter(
          (turn) =>
            turn.status === 'free' &&
            turn.startTime > now &&
            dayOf(turn.startTime) <= last,
        )
        .map(({ startTime, endTime, priceCents }) => ({
          startTime,
          endTime,
          priceCents,
        })),
    }));
  }

  /**
   * Las primeras horas libres de hoy o mañana en cada negocio publicado, para
   * reservar desde la lista sin entrar a buscar.
   */
  async getNextFree(cityCode?: string): Promise<NextFree[]> {
    const businesses = await this.businessesService.findAllPublic(cityCode);
    if (businesses.length === 0) return [];
    const today = dayOf(new Date());
    const all = await this.availability.turnsOf(
      businesses.map((business) => ({ business, services: business.services })),
      today,
      2,
    );
    const now = new Date();
    return businesses.flatMap(({ id }) => {
      const free = all
        .filter(({ service }) => service.businessId === id)
        .flatMap(({ service, turns }) =>
          turns
            .filter((turn) => turn.status === 'free' && turn.startTime > now)
            .map(({ startTime }) => ({ service, startTime })),
        )
        .sort((a, b) => +a.startTime - +b.startTime);
      if (free.length === 0) return [];
      // Horas de un mismo día y un mismo tipo, para que se lean juntas.
      const [{ service: first, startTime }] = free;
      const hours = new Map(
        free
          .filter(
            (each) =>
              each.service.kind === first.kind &&
              each.service.durationMinutes === first.durationMinutes &&
              dayOf(each.startTime) === dayOf(startTime),
          )
          .reverse()
          .map((each) => [+each.startTime, each] as const),
      );
      return [
        {
          businessId: id,
          kind: first.kind,
          turns: [...hours.values()]
            .reverse()
            .slice(0, NEXT_FREE_TURNS)
            .map((each) => ({
              serviceId: each.service.id,
              startTime: each.startTime,
            })),
        },
      ];
    });
  }

  /** Cierra un rato. Las reservas que ya existen no se tocan. */
  async close(
    businessId: string,
    userId: string,
    dto: ClosureDto,
  ): Promise<void> {
    await this.changeClosures(businessId, userId, dto, (range, current) => {
      const all = [range, ...current];
      return [
        {
          startTime: new Date(Math.min(...all.map((r) => +r.startTime))),
          endTime: new Date(Math.max(...all.map((r) => +r.endTime))),
        },
      ];
    });
  }

  /** Vuelve a abrir un rato; lo demás que estaba cerrado sigue cerrado. */
  async open(
    businessId: string,
    userId: string,
    dto: ClosureDto,
  ): Promise<void> {
    await this.changeClosures(businessId, userId, dto, (range, current) =>
      current
        .flatMap((closure) => [
          { startTime: closure.startTime, endTime: range.startTime },
          { startTime: range.endTime, endTime: closure.endTime },
        ])
        .filter((rest) => rest.startTime < rest.endTime),
    );
  }

  /** Reemplaza los cierres que tocan el rango por los que devuelve `next`. */
  private async changeClosures(
    businessId: string,
    userId: string,
    dto: ClosureDto,
    next: (range: Range, current: Range[]) => Range[],
  ): Promise<void> {
    await this.businessesService.findOneManaged(businessId, userId);
    const range = this.parseRange(dto);

    await this.dataSource.transaction(async (manager) => {
      const services = await this.findServices(
        manager,
        businessId,
        dto.serviceId,
      );
      for (const { id: serviceId } of services) {
        await this.availability.lockService(manager, serviceId);
        const current = await manager.find(Closure, {
          where: {
            serviceId,
            startTime: LessThan(range.endTime),
            endTime: MoreThan(range.startTime),
          },
        });
        await manager.softRemove(current);
        await manager.save(
          next(range, current).map(({ startTime, endTime }) =>
            manager.create(Closure, {
              businessId,
              serviceId,
              startTime,
              endTime,
            }),
          ),
        );
      }
    });
  }

  private async findServices(
    manager: EntityManager,
    businessId: string,
    serviceId?: string,
  ): Promise<Service[]> {
    // Siempre en el mismo orden, para que dos cierres a la vez no se interbloqueen.
    const services = await manager.find(Service, {
      where: {
        businessId,
        isActive: true,
        ...(serviceId && { id: serviceId }),
      },
      order: { id: 'ASC' },
    });
    if (services.length === 0) {
      throw new NotFoundException('Cancha no encontrada');
    }
    return services;
  }

  private parseRange(dto: ClosureDto): Range {
    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);
    const minutes = (+endTime - +startTime) / MINUTE_MS;
    if (minutes <= 0) {
      throw new BadRequestException(
        'La hora final debe ser después del inicio',
      );
    }
    if (minutes > MAX_CLOSURE_DAYS * DAY_MINUTES) {
      throw new BadRequestException(
        `Puedes cerrar máximo ${MAX_CLOSURE_DAYS} días a la vez`,
      );
    }
    return { startTime, endTime };
  }
}
