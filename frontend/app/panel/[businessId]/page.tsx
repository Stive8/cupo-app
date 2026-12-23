import { Agenda } from '@/components/panel/agenda';
import { byName } from '@/lib/courts';
import { dayKey, isDay } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness, listCourts } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import { hasStaff, sortServices } from '@/lib/verticals';
import type {
  BookingView,
  BusinessTasks,
  CustomerSummary,
  DayBoard,
  StaffMember,
} from '@/lib/types/api';

export default async function AgendaPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ dia?: string; ver?: string }>;
}) {
  const { businessId } = await params;
  const { dia, ver } = await searchParams;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);

  const now = new Date().toISOString();
  const day = isDay(dia) ? dia : dayKey(now);
  const view = ver === 'proximas' ? 'proximas' : 'dia';
  const bookingsPath = `/bookings/business/${businessId}`;

  const isStaffed = hasStaff(business);
  const [board, bookings, tasks, customers, services, staff] = await Promise.all([
    apiFetch<DayBoard>(`/agenda/${businessId}`, { token, query: { day } }),
    apiFetch<BookingView[]>(bookingsPath, {
      token,
      query: view === 'dia' ? { day } : { upcoming: 'true' },
    }),
    apiFetch<BusinessTasks>(`${bookingsPath}/tasks`, { token }),
    apiFetch<CustomerSummary[]>(`${bookingsPath}/customers`, { token }),
    isStaffed ? listCourts(businessId) : [],
    isStaffed ? apiFetch<StaffMember[]>(`/staff/business/${businessId}`) : [],
  ]);
  board.services.sort((a, b) => byName(a.service, b.service));

  return (
    <Agenda
      business={business}
      view={view}
      board={board}
      services={sortServices(services)}
      staff={staff}
      bookings={bookings}
      tasks={tasks}
      customers={customers}
      now={now}
    />
  );
}
