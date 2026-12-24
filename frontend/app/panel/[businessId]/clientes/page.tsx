import type { Metadata } from 'next';
import { Customers } from '@/components/panel/customers';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import type { CustomerSummary, LapsedCustomer } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Clientes | Reservanza' };

export default async function CustomersPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);
  const path = `/bookings/business/${businessId}`;
  const [customers, lapsed] = await Promise.all([
    apiFetch<CustomerSummary[]>(`${path}/customers`, { token }),
    business.premiumUntil ? apiFetch<LapsedCustomer[]>(`${path}/lapsed`, { token }) : null,
  ]);
  return (
    <Customers
      business={business}
      customers={customers}
      lapsed={lapsed}
      now={new Date().toISOString()}
    />
  );
}
