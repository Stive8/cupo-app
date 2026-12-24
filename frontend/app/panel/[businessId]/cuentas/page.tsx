import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Accounts } from '@/components/panel/accounts';
import { workdayOf } from '@/lib/schedule';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import type { AccountsPeriod, AccountsSummary, BookingView } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Cuentas | Reservanza' };

const PERIODS: Record<string, AccountsPeriod> = { dia: 'day', semana: 'week', mes: 'month' };

export default async function AccountsPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const { businessId } = await params;
  const { periodo } = await searchParams;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);
  if (!business.isOwner) redirect(`/panel/${businessId}`);

  const period = PERIODS[periodo ?? ''] ?? 'day';
  const [summary, today] = await Promise.all([
    apiFetch<AccountsSummary>(`/accounts/${businessId}`, { token, query: { period } }),
    apiFetch<BookingView[]>(`/bookings/business/${businessId}`, {
      token,
      query: { day: workdayOf(business, new Date()) },
    }),
  ]);
  const missingCents = today
    .filter((booking) => booking.status !== 'pending')
    .reduce((total, booking) => total + booking.balanceCents, 0);

  return (
    <Accounts
      businessId={businessId}
      period={period}
      summary={summary}
      missingCents={missingCents}
    />
  );
}
