import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BusinessEditor } from '@/components/wizard/business-editor';
import { draftFrom } from '@/components/wizard/draft';
import { isEditable } from '@/components/wizard/editable';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness, listCourts } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import type { City } from '@/lib/types/api';
import { hasStaff, sortServices } from '@/lib/verticals';

export const metadata: Metadata = { title: 'Mi negocio | Reservanza' };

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
  // En una barbería el precio va en cada servicio.
  if (seccion === 'precio' && hasStaff(business)) notFound();
  return (
    <BusinessEditor
      businessId={businessId}
      section={seccion}
      initial={draftFrom(business, hasStaff(business) ? sortServices(courts) : courts, cities)}
      isOwner={business.isOwner}
      hasAccount={business.hasDirectPayment}
      cities={seccion === 'lugar' ? cities : []}
    />
  );
}
