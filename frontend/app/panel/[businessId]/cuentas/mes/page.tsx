import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MonthReport } from '@/components/panel/month-report';
import { actionClass } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { PremiumTeaser } from '@/components/panel/premium';
import { isMonth, dayKey } from '@/lib/format';
import { workdayOf } from '@/lib/schedule';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import type { MonthReport as Report } from '@/lib/types/api';
import { hasStaff } from '@/lib/verticals';

export const metadata: Metadata = { title: 'Cuentas del mes | Reservanza' };

export default async function MonthPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ mes?: string }>;
}) {
  const { businessId } = await params;
  const { mes } = await searchParams;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);
  if (!business.isOwner) redirect(`/panel/${businessId}`);

  const current = workdayOf(business, new Date()).slice(0, 7);
  const first = dayKey(business.createdAt).slice(0, 7);
  const month = isMonth(mes) && mes >= first && mes <= current ? mes : current;

  return (
    <>
      <div>
        <GoLink href={`/panel/${businessId}/cuentas`} className={actionClass('link', '-ml-1')}>
          Volver a Cuentas
        </GoLink>
        <h1 className="titulo-1">Mes completo</h1>
      </div>
      {business.premiumUntil ? (
        <MonthReport
          businessId={businessId}
          first={first}
          current={current}
          report={await apiFetch<Report>(`/accounts/${businessId}/report`, {
            token,
            query: { month },
          })}
        />
      ) : (
        <PremiumTeaser>
          {hasStaff(business)
            ? 'Compara un mes con otro, mira cuánto le toca a cada barbero y descarga todo para Excel.'
            : 'Compara un mes con otro, mira cuánto deja cada cancha y descarga todo para Excel.'}
        </PremiumTeaser>
      )}
    </>
  );
}
