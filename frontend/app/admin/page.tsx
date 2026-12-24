import type { Metadata } from 'next';
import { apiFetch } from '@/lib/server/api';
import { requireRole } from '@/lib/server/session';
import type { AdminBusiness } from '@/lib/types/api';
import { Admin } from './admin';

export const metadata: Metadata = { title: 'Administrar | Reservanza', robots: { index: false } };

export default async function AdminPage() {
  const { token } = await requireRole('admin');
  const businesses = await apiFetch<AdminBusiness[]>('/premium/admin', { token });
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-5 py-8">
      <Admin businesses={businesses} />
    </div>
  );
}
