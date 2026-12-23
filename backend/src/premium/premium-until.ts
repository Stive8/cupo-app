import { EntityManager, In, MoreThan } from 'typeorm';
import { PremiumGrant } from './entities/premium-grant.entity';

/** De esos negocios, hasta cuándo es Premium cada uno. Los que no lo son no salen. */
export async function findPremiumUntil(
  manager: EntityManager,
  businessIds: string[],
): Promise<Map<string, Date>> {
  const grants = await manager.find(PremiumGrant, {
    where: { businessId: In(businessIds), endsAt: MoreThan(new Date()) },
    order: { endsAt: 'ASC' },
  });
  return new Map(grants.map(({ businessId, endsAt }) => [businessId, endsAt]));
}
