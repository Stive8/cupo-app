import { hideBusinessGuide } from '@/app/actions';
import { Guide } from '@/components/guide';
import { Agenda } from '@/components/panel/agenda';
import { ShareBusiness } from '@/components/panel/share-business';
import { byName } from '@/lib/courts';
import { isDay } from '@/lib/format';
import { workdayOf } from '@/lib/schedule';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness, listCourts } from '@/lib/server/businesses';
import { isGuideHidden } from '@/lib/server/guides';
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
  const day = isDay(dia) ? dia : workdayOf(business, now);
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

  // Con la primera reserva ya sabe usarla.
  const showGuide = customers.length === 0 && !(await isGuideHidden('negocio'));
  const isPublished = business.status === 'active';

  return (
    <>
      {showGuide && (
        <Guide
          title="Así usas tu agenda"
          steps={[
            {
              title: 'Anota a quien llame o llegue',
              text: 'Toca un espacio libre y escribe su nombre. Nadie más puede tomar esa hora.',
            },
            {
              title: 'Manda el enlace de tu negocio',
              text: isPublished
                ? 'Tus clientes ven qué hay libre y apartan solos.'
                : 'Cuando aprobemos tu negocio, tus clientes apartan solos desde ahí.',
              action: isPublished && <ShareBusiness business={business} />,
            },
            {
              title: 'Anota lo que te pagan',
              text: 'Toca la reserva y marca si fue en efectivo o por transferencia.',
            },
          ]}
          onHide={hideBusinessGuide}
        />
      )}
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
    </>
  );
}
