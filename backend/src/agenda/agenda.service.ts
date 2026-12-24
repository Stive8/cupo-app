import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, LessThan, MoreThan } from 'typeorm';
import { BusinessesService } from '../businesses/businesses.service';
import { Business, DayHours } from '../businesses/entities/business.entity';
import { StaffMember } from '../businesses/entities/staff-member.entity';
import { hoursOn, workdayOf, workdayRange } from '../businesses/schedule';
import { rulesOf } from '../businesses/verticals';
import { holidayOf } from '../common/holidays';
import {
  addDays,
  atMinute,
  DAY_MINUTES,
  dayOf,
  lastBookableDay,
  MINUTE_MS,
  overlaps,
  Range,
} from '../common/time';
import { Service } from '../services/entities/service.entity';
import {
  AvailabilityService,
  Resource,
  ServiceTurns,
  TurnStatus,
} from './availability.service';
import { AvailabilityQueryDto, ClosureDto } from './dto/agenda.dto';
import { Closure } from './entities/closure.entity';
import { hoursOf, subtract, Turn } from './turns';

const DEFAULT_DAYS = 7;
const MAX_CLOSURE_DAYS = 31;
const NEXT_FREE_TURNS = 3;
/** Quien llega sin cita queda anotado desde el último cuarto de hora. */
const WALK_IN_MS = 15 * MINUTE_MS;

export interface NextFree {
  businessId: string;
  kind: string | null;
  serviceName: string;
  turns: { serviceId: string; startTime: Date }[];
  /** La jornada de esas horas, para dibujarla completa. */
  day: DayOutline;
}

/** Una jornada hora por hora, desde que abre: si ya pasó, si está llena o si está libre. */
export interface DayOutline {
  startTime: Date;
  hours: ('past' | 'busy' | 'free')[];
}

/** Una jornada: si cierra después de medianoche, llega hasta esa hora. */
export interface DayBoard extends Range {
  day: string;
  /** Nombre del festivo, si lo es. */
  holiday: string | null;
  hours: DayHours;
  /** Turnos por cancha; vacío si la agenda es de cada persona. */
  services: ServiceTurns[];
  /** Una columna por persona; vacío en canchas. */
  staff: StaffDay[];
}

/** Día de una persona, sin sus citas: qué ratos le quedan libres o cerró. */
export interface StaffDay {
  id: string;
  name: string;
  serviceIds: string[] | null;
  /** Null si ese día descansa o el negocio no abre. */
  hours: DayHours;
  /** Ya no trabaja aquí, pero ese día tuvo citas. */
  isGone: boolean;
  ranges: (Range & { status: TurnStatus })[];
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
    const { hasStaff } = rulesOf(business);
    return {
      day,
      ...workdayRange(business, day),
      holiday: holidayOf(day),
      hours: hoursOn(business, day),
      services: hasStaff
        ? []
        : await this.availability.turnsBetween(business, day, 1),
      staff: hasStaff ? await this.getStaffDay(business, day) : [],
    };
  }

  private async getStaffDay(
    business: Business,
    day: string,
  ): Promise<StaffDay[]> {
    const { taken, closed } = await this.availability.findBusy(
      [business.id],
      workdayRange(business, day),
    );
    const everyone = await this.dataSource.manager.find(StaffMember, {
      where: { businessId: business.id },
      order: { createdAt: 'ASC', name: 'ASC' },
      withDeleted: true,
    });
    const now = new Date(Math.floor(Date.now() / WALK_IN_MS) * WALK_IN_MS);

    return everyone
      .filter((member) => !member.deletedAt || taken.has(member.id))
      .map((member) => {
        const isGone = !!member.deletedAt;
        const hours = isGone ? null : hoursOf(business, member, day);
        const open = hours && {
          startTime: atMinute(day, hours.open),
          endTime: atMinute(day, hours.close),
        };
        const bookings = taken.get(member.id) ?? [];
        const closures = closed.get(member.id) ?? [];
        const mark = (ranges: Range[], status: TurnStatus) =>
          ranges.map(({ startTime, endTime }) => ({
            startTime,
            endTime,
            status,
          }));
        const ranges = open
          ? [
              ...subtract(open, [...bookings, ...closures]).flatMap((gap) =>
                gap.startTime < now && now < gap.endTime
                  ? [
                      ...mark([{ ...gap, endTime: now }], 'past'),
                      ...mark([{ ...gap, startTime: now }], 'free'),
                    ]
                  : mark([gap], gap.endTime <= now ? 'past' : 'free'),
              ),
              // Un cierre puede pisar una cita que ya estaba: ahí manda la cita.
              ...mark(
                closures
                  .filter((closure) => overlaps(closure, open))
                  .map((closure) => ({
                    startTime: new Date(
                      Math.max(+closure.startTime, +open.startTime),
                    ),
                    endTime: new Date(
                      Math.min(+closure.endTime, +open.endTime),
                    ),
                  }))
                  .flatMap((closure) => subtract(closure, bookings)),
                'closed',
              ),
            ].sort((a, b) => +a.startTime - +b.startTime)
          : [];
        const { id, name, serviceIds } = member;
        return { id, name, serviceIds, hours, isGone, ranges };
      });
  }

  /** Turnos que un cliente puede reservar en un negocio publicado. */
  async getFreeTurns(
    businessId: string,
    query: AvailabilityQueryDto,
  ): Promise<
    { serviceId: string; staffMemberId: string | null; turns: Turn[] }[]
  > {
    const business = await this.businessesService.findOnePublic(businessId);
    const services = await this.availability.turnsBetween(
      business,
      query.from,
      query.days ?? DEFAULT_DAYS,
      { serviceId: query.serviceId },
    );
    const now = new Date();
    const last = lastBookableDay();
    return services.map(({ service, staffMember, turns }) => ({
      serviceId: service.id,
      staffMemberId: staffMember?.id ?? null,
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
    const now = new Date();
    const all = await this.availability.turnsOf(
      businesses.map((business) => ({
        business,
        services: this.mainServices(business, business.services),
      })),
      // Desde ayer, por si la noche de ayer sigue abierta.
      addDays(dayOf(now), -1),
      3,
    );
    return businesses.flatMap((business) => {
      const { id } = business;
      const free = all
        .filter(({ service }) => service.businessId === id)
        .flatMap(({ service, turns }) =>
          turns
            .filter((turn) => turn.status === 'free' && turn.startTime > now)
            .map(({ startTime, endTime }) => ({ service, startTime, endTime })),
        )
        .sort((a, b) => +a.startTime - +b.startTime);
      if (free.length === 0) return [];
      // Horas de un mismo día y un mismo tipo, para que se lean juntas.
      const [{ service: first, startTime }] = free;
      const day = workdayOf(business, startTime);
      const alike = free.filter(
        ({ service, startTime }) =>
          service.kind === first.kind &&
          service.durationMinutes === first.durationMinutes &&
          workdayOf(business, startTime) === day,
      );
      const hours = new Map(
        [...alike].reverse().map((each) => [+each.startTime, each] as const),
      );
      return [
        {
          businessId: id,
          kind: first.kind,
          serviceName: first.name,
          turns: [...hours.values()]
            .reverse()
            .slice(0, NEXT_FREE_TURNS)
            .map((each) => ({
              serviceId: each.service.id,
              startTime: each.startTime,
            })),
          day: this.outline(business, day, alike, now),
        },
      ];
    });
  }

  private outline(
    business: Business,
    day: string,
    free: Range[],
    now: Date,
  ): DayOutline {
    // Si hay una hora libre es porque ese día abre.
    const { open, close } = hoursOn(business, day)!;
    const hours = Array.from(
      { length: Math.ceil((close - open) / 60) },
      (_, i) => {
        const hour = {
          startTime: atMinute(day, open + i * 60),
          endTime: atMinute(day, Math.min(close, open + (i + 1) * 60)),
        };
        if (free.some((turn) => overlaps(turn, hour))) return 'free';
        return hour.startTime <= now ? 'past' : 'busy';
      },
    );
    return { startTime: atMinute(day, open), hours };
  }

  /**
   * En la lista se anuncian horas de un solo servicio por barbería: el corte o,
   * si no lo tiene, el primero. Las canchas se anuncian todas.
   */
  private mainServices(business: Business, services: Service[]): Service[] {
    const { hasStaff, kinds } = rulesOf(business);
    if (!hasStaff) return services;
    const main =
      services.find((service) => service.kind === kinds[0]) ?? services[0];
    return main ? [main] : [];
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
    const business = await this.businessesService.findOneManaged(
      businessId,
      userId,
    );
    const range = this.parseRange(dto);

    await this.dataSource.transaction(async (manager) => {
      const resources = await this.lockResources(manager, business, dto);
      for (const resource of resources) {
        const current = await manager.find(Closure, {
          where: {
            ...resource,
            startTime: LessThan(range.endTime),
            endTime: MoreThan(range.startTime),
          },
        });
        await manager.softRemove(current);
        await manager.save(
          next(range, current).map(({ startTime, endTime }) =>
            manager.create(Closure, {
              businessId,
              ...resource,
              startTime,
              endTime,
            }),
          ),
        );
      }
    });
  }

  private async lockResources(
    manager: EntityManager,
    business: Business,
    { serviceId, staffMemberId }: ClosureDto,
  ): Promise<Resource[]> {
    if (rulesOf(business).hasStaff) {
      if (serviceId) {
        throw new BadRequestException('Elige a quién le cierras la agenda');
      }
      const staff = await this.availability.lockStaff(
        manager,
        business.id,
        staffMemberId,
      );
      return staff.map(({ id }) => ({ staffMemberId: id }));
    }
    // Siempre en el mismo orden, para que dos cierres a la vez no se interbloqueen.
    const services = await manager.find(Service, {
      where: {
        businessId: business.id,
        isActive: true,
        ...(serviceId && { id: serviceId }),
      },
      order: { id: 'ASC' },
    });
    if (services.length === 0) {
      throw new NotFoundException('Cancha no encontrada');
    }
    for (const { id } of services) {
      await this.availability.lockService(manager, id);
    }
    return services.map(({ id }) => ({ serviceId: id }));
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
