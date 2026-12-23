import type { Metadata } from 'next';
import { Customers } from '@/components/panel/customers';
import { apiFetch } from '@/lib/server/api';
import { requirePanel } from '@/lib/server/session';
import type { CustomerSummary } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Clientes | Cupo' };

export default async function CustomersPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { token } = await requirePanel();
  const customers = await apiFetch<CustomerSummary[]>(
    `/bookings/business/${businessId}/customers`,
    { token },
  );
  return <Customers customers={customers} now={new Date().toISOString()} />;
}
