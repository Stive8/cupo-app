import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { BusinessesService } from '../businesses/businesses.service';
import { Business } from '../businesses/entities/business.entity';
import { PREMIUM_PRICE_CENTS, PREMIUM_TRIAL_DAYS } from '../common/constants';
import { addMonths, DAY_MINUTES, MINUTE_MS } from '../common/time';
import {
  GrantPremiumDto,
  AdminBusiness,
  PremiumStatus,
} from './dto/premium.dto';
import { PremiumGrant, PremiumKind } from './entities/premium-grant.entity';

@Injectable()
export class PremiumService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly businessesService: BusinessesService,
  ) {}

  async getStatus(businessId: string, ownerId: string): Promise<PremiumStatus> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    return this.statusOf(this.dataSource.manager, businessId);
  }

  /** Los días de prueba: una sola vez por negocio, y sin haber tenido Premium. */
  startTrial(businessId: string, ownerId: string): Promise<PremiumStatus> {
    return this.dataSource.transaction(async (manager) => {
      await this.businessesService.findOneOwned(businessId, ownerId, manager);
      await this.lockBusiness(manager, businessId);
      const { canTry } = await this.statusOf(manager, businessId);
      if (!canTry) {
        throw new ConflictException('Este negocio ya usó sus días de prueba');
      }
      const startsAt = new Date();
      await manager.save(
        manager.create(PremiumGrant, {
          businessId,
          kind: PremiumKind.TRIAL,
          startsAt,
          endsAt: new Date(
            +startsAt + PREMIUM_TRIAL_DAYS * DAY_MINUTES * MINUTE_MS,
          ),
          createdBy: ownerId,
        }),
      );
      return this.statusOf(manager, businessId);
    });
  }

  /** Todos los negocios, para quien administra Reservanza. */
  async findAll(): Promise<AdminBusiness[]> {
    const { manager } = this.dataSource;
    const businesses = await manager.find(Business, {
      relations: { owner: true },
      order: { createdAt: 'DESC' },
    });
    const grants = await manager.find(PremiumGrant, {
      order: { endsAt: 'ASC' },
    });
    const now = new Date();
    const notes = await this.businessesService.findReviewNotes(
      businesses.map(({ id }) => id),
    );
    return businesses.map((business) => {
      const { id, name, vertical, address, city, phone, owner } = business;
      const own = grants.filter(({ businessId }) => businessId === id);
      const last = own.at(-1);
      return {
        id,
        name,
        vertical,
        address,
        city,
        status: business.status,
        reviewedAt: business.reviewedAt,
        reviewNote: notes.get(id) ?? null,
        createdAt: business.createdAt,
        phone,
        // La cuenta del dueño pudo borrarse y el negocio seguir.
        ownerName: owner?.fullName ?? 'Cuenta borrada',
        ownerEmail: owner?.email ?? null,
        until: last && last.endsAt > now ? last.endsAt : null,
        kind: last && last.endsAt > now ? last.kind : null,
        usedTrial: own.some(({ kind }) => kind === PremiumKind.TRIAL),
      };
    });
  }

  /** Suma meses a lo que ya tenga, para que renovar antes no quite días. */
  async grant(
    businessId: string,
    adminId: string,
    { kind, months }: GrantPremiumDto,
  ): Promise<PremiumStatus> {
    return this.dataSource.transaction(async (manager) => {
      await this.lockBusiness(manager, businessId);
      const { until } = await this.statusOf(manager, businessId);
      const startsAt = until ?? new Date();
      await manager.save(
        manager.create(PremiumGrant, {
          businessId,
          kind,
          startsAt,
          endsAt: addMonths(startsAt, months),
          amountCents:
            kind === PremiumKind.PAID ? months * PREMIUM_PRICE_CENTS : 0,
          createdBy: adminId,
        }),
      );
      return this.statusOf(manager, businessId);
    });
  }

  /** Quita lo último que se activó, si fue un error. Lo anterior sigue igual. */
  async undoLast(businessId: string): Promise<PremiumStatus> {
    return this.dataSource.transaction(async (manager) => {
      await this.lockBusiness(manager, businessId);
      const last = await this.findLast(manager, businessId);
      if (!last || last.endsAt <= new Date()) {
        throw new ConflictException('Este negocio no tiene Premium activo');
      }
      await manager.softRemove(last);
      return this.statusOf(manager, businessId);
    });
  }

  private async statusOf(
    manager: EntityManager,
    businessId: string,
  ): Promise<PremiumStatus> {
    const last = await this.findLast(manager, businessId);
    const isActive = last !== null && last.endsAt > new Date();
    return {
      until: isActive ? last.endsAt : null,
      kind: isActive ? last.kind : null,
      canTry: last === null,
      trialDays: PREMIUM_TRIAL_DAYS,
      priceCents: PREMIUM_PRICE_CENTS,
    };
  }

  private findLast(
    manager: EntityManager,
    businessId: string,
  ): Promise<PremiumGrant | null> {
    return manager.findOne(PremiumGrant, {
      where: { businessId },
      order: { endsAt: 'DESC' },
    });
  }

  /** Dos toques seguidos no pueden sumar el mismo tiempo dos veces. */
  private async lockBusiness(
    manager: EntityManager,
    id: string,
  ): Promise<void> {
    const business = await manager.findOne(Business, {
      where: { id },
      lock: { mode: 'for_no_key_update' },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
  }
}
