import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import {
  Payment,
  PaymentProvider,
  PaymentStatus,
} from '../payments/entities/payment.entity';
import { Service } from '../services/entities/service.entity';
import { findCity } from '../cities/cities';
import { BusinessMember } from '../team/entities/business-member.entity';
import {
  Business,
  BusinessStatus,
  BusinessVertical,
  DirectPayment,
} from './entities/business.entity';
import { StaffMember } from './entities/staff-member.entity';
import { hasOverlappingDays } from './schedule';
import { rulesOf } from './verticals';
import { findPremiumUntil } from '../premium/premium-until';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';

/** Negocio con sus servicios, para pintar el listado con una sola consulta. */
export type BusinessWithServices = Business & { services: Service[] };

/** Negocio visto desde el panel. El encargado no es dueño: no ve las cuentas. */
export type ManagedBusiness = Business & {
  isOwner: boolean;
  hasDirectPayment: boolean;
  /** A dónde le pagan el anticipo. Siempre null para el encargado. */
  directPayment: DirectPayment | null;
  /** Hasta cuándo tiene Reservanza Premium; null en el plan gratis. */
  premiumUntil: Date | null;
  /** Lo que le falta para aprobarlo, o por qué se suspendió. */
  reviewNote: string | null;
};

/** Lo que se comprueba al revisar un negocio. */
const IDENTITY = ['name', 'phone', 'address', 'cityCode'] as const;

@Injectable()
export class BusinessesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Business)
    private readonly businessesRepository: Repository<Business>,
    private readonly config: ConfigService,
  ) {}

  /** Crea el negocio con sus canchas, o servicios y equipo. Sale cuando Reservanza lo revise. */
  async create(
    ownerId: string,
    { services, staff = [], ...dto }: CreateBusinessDto,
  ): Promise<BusinessWithServices> {
    const vertical = dto.vertical ?? BusinessVertical.SPORTS_FIELD;
    const { hasStaff, defaultDepositPercentage } = rulesOf({ vertical });
    const depositPercentage = dto.depositPercentage ?? defaultDepositPercentage;
    if (hasStaff !== staff.length > 0) {
      throw new BadRequestException(
        hasStaff
          ? 'Agrega al menos a una persona que atienda'
          : 'En este negocio la agenda no va por persona',
      );
    }
    if (
      staff.some(({ serviceIndexes }) =>
        serviceIndexes?.some((index) => index >= services.length),
      )
    ) {
      throw new BadRequestException('Elige servicios de este negocio');
    }

    const draft = this.businessesRepository.create({
      ...dto,
      city: findCity(dto.cityCode)!.name,
      ownerId,
      vertical,
      depositPercentage,
      status: BusinessStatus.PENDING,
    });
    this.assertSchedule(draft);

    return this.dataSource.transaction(async (manager) => {
      const business = await manager.save(draft);
      const saved = await manager.save(
        services.map((service) =>
          manager.create(Service, { ...service, businessId: business.id }),
        ),
      );
      await manager.save(
        staff.map(({ name, daysOff, serviceIndexes }, index) =>
          manager.create(StaffMember, {
            businessId: business.id,
            name,
            daysOff,
            serviceIds: serviceIndexes?.map((i) => saved[i].id) ?? null,
            // Se guardan a la vez: así quedan en el orden en que los escribieron.
            createdAt: new Date(Date.now() + index),
          }),
        ),
      );
      return { ...business, services: saved };
    });
  }

  /** Negocios propios y los que maneja como encargado. */
  async findAllManaged(userId: string): Promise<ManagedBusiness[]> {
    const memberships = await this.dataSource.manager.find(BusinessMember, {
      where: { userId },
    });
    const businesses = await this.businessesRepository.find({
      where: [
        { ownerId: userId },
        { id: In(memberships.map((member) => member.businessId)) },
      ],
      order: { createdAt: 'ASC' },
    });
    const ids = businesses.map(({ id }) => id);
    const payments = await this.findDirectPayments(ids);
    const premium = await findPremiumUntil(this.dataSource.manager, ids);
    const notes = await this.findReviewNotes(ids);
    return businesses.map((business) => {
      const isOwner = business.ownerId === userId;
      const directPayment = payments.get(business.id) ?? null;
      return {
        ...business,
        isOwner,
        hasDirectPayment: directPayment !== null,
        directPayment: isOwner ? directPayment : null,
        premiumUntil: premium.get(business.id) ?? null,
        reviewNote: notes.get(business.id) ?? null,
      };
    });
  }

  /** Negocios publicados, todos o los de una ciudad. */
  async findAllPublic(cityCode?: string): Promise<BusinessWithServices[]> {
    const businesses = await this.businessesRepository.find({
      where: { status: BusinessStatus.ACTIVE, ...(cityCode && { cityCode }) },
      order: { createdAt: 'ASC' },
    });
    const services = businesses.length
      ? await this.dataSource.manager.find(Service, {
          where: {
            businessId: In(businesses.map((b) => b.id)),
            isActive: true,
          },
          // Con precios iguales, el orden no puede depender de la base.
          order: { priceCents: 'ASC', name: 'ASC' },
        })
      : [];
    const direct = await this.findWithDirectPayment(
      businesses.map(({ id }) => id),
    );
    return businesses.map((business) => ({
      ...business,
      depositPercentage: this.depositOf(business, direct.has(business.id)),
      services: services.filter(
        (service) => service.businessId === business.id,
      ),
    }));
  }

  /*
   * Dentro de una transacción hay que pasar su `manager`: pedir otra conexión
   * mientras se ocupa una deja la app colgada cuando llegan varias a la vez.
   */

  async findOnePublic(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Business> {
    const business = await manager.findOne(Business, {
      where: { id, status: BusinessStatus.ACTIVE },
    });
    if (!business) {
      throw new NotFoundException('Negocio no encontrado');
    }
    return business;
  }

  /** Lo que ve quien va a reservar: si paga el anticipo directo, pero no a dónde. */
  async findProfile(
    id: string,
  ): Promise<Business & { hasDirectPayment: boolean }> {
    const business = await this.findOnePublic(id);
    const hasDirectPayment = (await this.findDirectPayment(id)) !== null;
    return {
      ...business,
      depositPercentage: this.depositOf(business, hasDirectPayment),
      hasDirectPayment,
    };
  }

  /** El anticipo que de verdad se le pide a quien reserva. */
  async findDeposit(
    business: Business,
    manager: EntityManager,
  ): Promise<number> {
    const direct = await this.findDirectPayment(business.id, manager);
    return this.depositOf(business, direct !== null);
  }

  /**
   * Si nadie puede recibir el anticipo, no se pide: el negocio no pone su cuenta y
   * los pagos por la app no están conectados. Lo que eligió se guarda para después.
   */
  private depositOf(
    { depositPercentage }: Business,
    hasDirectPayment: boolean,
  ): number {
    const hasOnlinePayments =
      !!this.config.get<string>('WOMPI_PUBLIC_KEY') &&
      !!this.config.get<string>('WOMPI_INTEGRITY_SECRET');
    return hasDirectPayment || hasOnlinePayments ? depositPercentage : 0;
  }

  /** A dónde pagarle el anticipo al negocio; null si no lo recibe directo. */
  async findDirectPayment(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<DirectPayment | null> {
    return (await this.findDirectPayments([id], manager)).get(id) ?? null;
  }

  /** De esos negocios, a cuáles se les paga el anticipo directo. */
  async findWithDirectPayment(ids: string[]): Promise<Set<string>> {
    return new Set((await this.findDirectPayments(ids)).keys());
  }

  private async findDirectPayments(
    ids: string[],
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Map<string, DirectPayment>> {
    const businesses = await manager.find(Business, {
      where: { id: In(ids), directPayment: Not(IsNull()) },
      select: { id: true, directPayment: true },
    });
    return new Map(businesses.map((each) => [each.id, each.directPayment!]));
  }

  /** Lo que les dijo Reservanza al revisarlos. */
  async findReviewNotes(ids: string[]): Promise<Map<string, string>> {
    const businesses = await this.businessesRepository.find({
      where: { id: In(ids), reviewNote: Not(IsNull()) },
      select: { id: true, reviewNote: true },
    });
    return new Map(businesses.map((each) => [each.id, each.reviewNote!]));
  }

  async findById(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Business> {
    const business = await manager.findOne(Business, { where: { id } });
    if (!business) {
      throw new NotFoundException('Negocio no encontrado');
    }
    return business;
  }

  /** Corta el paso a las funciones de Reservanza Premium si el negocio no lo tiene. */
  async assertPremium(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<void> {
    if (!(await findPremiumUntil(manager, [id])).has(id)) {
      throw new ForbiddenException(
        'Esto es de Reservanza Premium. Actívalo primero',
      );
    }
  }

  async findOneOwned(
    id: string,
    ownerId: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Business> {
    const business = await this.findById(id, manager);
    if (business.ownerId !== ownerId) {
      throw new ForbiddenException('No tienes acceso a este negocio');
    }
    return business;
  }

  /** Deja pasar al dueño y a sus encargados. */
  async findOneManaged(
    id: string,
    userId: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Business> {
    const business = await this.findById(id, manager);
    if (business.ownerId === userId) return business;
    const isMember = await manager.exists(BusinessMember, {
      where: { businessId: id, userId },
    });
    if (!isMember) {
      throw new ForbiddenException('No tienes acceso a este negocio');
    }
    return business;
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateBusinessDto,
  ): Promise<Business> {
    const business = await this.findOneManaged(id, userId);
    if (dto.directPayment !== undefined && business.ownerId !== userId) {
      throw new ForbiddenException(
        'Solo el dueño cambia a dónde le pagan el anticipo',
      );
    }
    if (dto.directPayment === null) await this.assertNobodyPaying(id);
    // Lo que se comprobó fue ese nombre en ese lugar: si cambia, se mira otra vez.
    const isAnother = IDENTITY.some(
      (field) => dto[field] !== undefined && dto[field] !== business[field],
    );
    if (isAnother) business.reviewedAt = null;
    Object.assign(business, dto);
    this.assertSchedule(business);
    if (dto.cityCode) business.city = findCity(dto.cityCode)!.name;
    return this.businessesRepository.save(business);
  }

  /** A quien ya le dijimos a dónde pagar no se le puede quitar la cuenta. */
  private async assertNobodyPaying(id: string): Promise<void> {
    const isPaying = await this.dataSource.manager.exists(Booking, {
      where: {
        businessId: id,
        status: BookingStatus.PENDING,
      },
    });
    if (isPaying) {
      throw new ConflictException(
        'Alguien reservó y puede estar pagándote. Responde primero en tu agenda si te llegó su anticipo',
      );
    }
  }

  /** Dos jornadas que se pisan ofrecerían la misma hora dos veces. */
  private assertSchedule(business: Business): void {
    if (hasOverlappingDays(business)) {
      throw new BadRequestException(
        'Una noche cierra después de la hora en que abres al día siguiente',
      );
    }
  }

  /** El dueño ya corrigió lo que le faltaba: vuelve a la lista de quien revisa. */
  async requestReview(id: string, ownerId: string): Promise<Business> {
    const business = await this.findOneOwned(id, ownerId);
    if (business.status === BusinessStatus.SUSPENDED) {
      throw new ForbiddenException('Este negocio está suspendido');
    }
    const hasService = await this.dataSource.manager.exists(Service, {
      where: { businessId: id, isActive: true },
    });
    if (!hasService) {
      throw new BadRequestException(
        'Agrega al menos una cancha o servicio antes de publicar',
      );
    }
    if (rulesOf(business).hasStaff) {
      const hasStaff = await this.dataSource.manager.exists(StaffMember, {
        where: { businessId: id },
      });
      if (!hasStaff) {
        throw new BadRequestException(
          'Agrega al menos a una persona que atienda antes de publicar',
        );
      }
    }
    if (business.status === BusinessStatus.PENDING) business.reviewNote = null;
    return this.businessesRepository.save(business);
  }

  async remove(id: string, ownerId: string): Promise<void> {
    const business = await this.findOneOwned(id, ownerId);
    await this.dataSource.transaction(async (manager) => {
      // Bloquear las canchas evita que entre una reserva mientras se elimina.
      await manager.find(Service, {
        where: { businessId: id },
        order: { id: 'ASC' },
        lock: { mode: 'for_no_key_update' },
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
      const owesRefunds = await manager.exists(Payment, {
        where: {
          booking: { businessId: id },
          status: PaymentStatus.REFUND_PENDING,
        },
      });
      if (owesRefunds) {
        throw new ConflictException(
          'Tienes devoluciones pendientes. Devuelve ese dinero antes de eliminar el negocio',
        );
      }
      const hasUnanswered = await manager.exists(Payment, {
        where: {
          booking: { businessId: id },
          provider: PaymentProvider.DIRECT,
          status: PaymentStatus.PENDING,
        },
      });
      if (hasUnanswered) {
        throw new ConflictException(
          'Alguien dice que te pagó. Responde si te llegó antes de eliminar el negocio',
        );
      }
      await manager.softRemove(business);
    });
  }
}
