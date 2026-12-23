import type { Metadata } from 'next';
import { apiFetch } from '@/lib/server/api';
import { requireRole } from '@/lib/server/session';
import type { PremiumBusiness } from '@/lib/types/api';
import { PremiumAdmin } from './premium-admin';

export const metadata: Metadata = { title: 'Administrar | Cupo', robots: { index: false } };

export default async function AdminPage() {
  const { token } = await requireRole('admin');
  const businesses = await apiFetch<PremiumBusiness[]>('/premium/admin', { token });
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-5 py-8">
      <PremiumAdmin businesses={businesses} />
    </div>
  );
}
