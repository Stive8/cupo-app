import type { Metadata } from 'next';
import { WizardLoader } from '@/components/wizard/wizard-loader';
import { apiFetch } from '@/lib/server/api';
import { requireRole } from '@/lib/server/session';
import type { City } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Publica tus canchas | Cupo' };

export default async function NewBusinessPage() {
  const { userId } = await requireRole('business_owner', '/panel');
  const cities = await apiFetch<City[]>('/cities');
  return <WizardLoader userId={userId} cities={cities} />;
}
