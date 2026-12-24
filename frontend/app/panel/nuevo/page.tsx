import type { Metadata } from 'next';
import { WizardLoader } from '@/components/wizard/wizard-loader';
import { apiFetch } from '@/lib/server/api';
import { OWNER_ROLES, requireRole } from '@/lib/server/session';
import type { City } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Publica tu negocio | Reservanza' };

export default async function NewBusinessPage() {
  const { userId } = await requireRole(OWNER_ROLES, '/panel');
  const cities = await apiFetch<City[]>('/cities');
  return <WizardLoader userId={userId} cities={cities} />;
}
