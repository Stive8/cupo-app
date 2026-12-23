import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BusinessEditor } from '@/components/wizard/business-editor';
import { draftFrom } from '@/components/wizard/draft';
import { isEditable } from '@/components/wizard/editable';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness, listCourts } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import type { City } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Mi negocio | Cupo' };

export default async function EditBusinessPage({
  params,
}: {
  params: Promise<{ businessId: string; seccion: string }>;
}) {
  const { businessId, seccion } = await params;
  if (!isEditable(seccion)) notFound();
  const { token } = await requirePanel();
  const [business, courts, cities] = await Promise.all([
    getManagedBusiness(token, businessId),
    listCourts(businessId),
    apiFetch<City[]>('/cities'),
  ]);
  return (
    <BusinessEditor
      businessId={businessId}
      section={seccion}
      initial={draftFrom(business, courts, cities)}
      cities={seccion === 'lugar' ? cities : []}
    />
  );
}
