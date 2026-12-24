import type { Metadata } from 'next';
import { InfoLinks } from '@/components/nav/info-links';
import { MyBusiness } from '@/components/panel/my-business';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness, listCourts } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import type { StaffMember, TeamMember } from '@/lib/types/api';
import { hasStaff } from '@/lib/verticals';

export const metadata: Metadata = { title: 'Mi negocio | Reservanza' };

export default async function MyBusinessPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);
  const [courts, staff, team] = await Promise.all([
    listCourts(businessId),
    hasStaff(business)
      ? apiFetch<StaffMember[]>(`/staff/business/${businessId}`)
      : Promise.resolve([]),
    business.isOwner
      ? apiFetch<TeamMember[]>(`/team/business/${businessId}`, { token })
      : Promise.resolve(null),
  ]);
  return (
    <>
      <MyBusiness business={business} courts={courts} staff={staff} team={team} />
      {/* El panel no lleva pie de página. */}
      <div className="mt-4 border-t pt-3">
        <InfoLinks />
      </div>
    </>
  );
}
