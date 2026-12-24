import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StepHeader } from '@/components/booking/step-header';
import { Step } from '@/components/step';
import { actionClass } from '@/components/kit';
import { lateNightNote } from '@/lib/booking-text';
import { groupCourts } from '@/lib/courts';
import {
  dayKey,
  formatCents,
  formatMoment,
  formatRelativeDay,
  formatTime,
  formatTimeRange,
} from '@/lib/format';
import { apiFetch, ApiError } from '@/lib/server/api';
import { listCourts } from '@/lib/server/businesses';
import { getChannels } from '@/lib/server/channels';
import { heldAt } from '@/lib/server/last-booking';
import { getSession } from '@/lib/server/session';
import { IS_TRIAL } from '@/lib/server/site';
import { workdayOf } from '@/lib/schedule';
import {
  appointmentsOf,
  depositOf,
  hoursOf,
  MAX_TURNS,
  type FreeByCourt,
  type FreeByStaff,
} from '@/lib/turns';
import type { Business, OwnBooking, Service, StaffMember } from '@/lib/types/api';
import { doesService, hasStaff } from '@/lib/verticals';
import { BookingForm } from './booking-form';

export const metadata: Metadata = { title: 'Revisa y reserva | Reservanza' };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Quien entró a sus reservas no vuelve a escribir sus datos. */
async function knownCustomer() {
  const session = await getSession();
  if (session?.role !== 'customer') return { name: '', phone: '', email: '' };
  // Es solo una ayuda: con la sesión vencida se puede reservar igual.
  const bookings = await apiFetch<OwnBooking[]>('/bookings/me', { token: session.token }).catch(
    () => [],
  );
  const last = bookings.at(-1)?.customer;
  return { name: last?.fullName ?? '', phone: last?.phone ?? '', email: last?.email ?? '' };
}

interface Search {
  negocio?: string;
  tipo?: string;
  cancha?: string;
  con?: string;
  inicio?: string;
  turnos?: string;
}

/** Lo que se va a reservar, sea una cancha o una cita. */
interface Selection {
  serviceIds: string[];
  staffMemberId?: string;
  /** Solo qué: "Fútbol 5" o "Corte". */
  name: string;
  /** "Fútbol 5, Cancha 2" o "Corte con Andrés". */
  what: string;
  /** La hora elegida, si todavía está libre. */
  hour?: { startTime: string; endTime: string; totalCents: number };
  /** Lo elegido, para volver sin perderlo. */
  choice: Record<string, string>;
  /** No hubo que preguntar qué: hay una sola opción. */
  only: boolean;
}

function selectCourt(
  courts: Service[],
  free: FreeByCourt,
  tipo: string,
  turns: number,
  { cancha, inicio }: Search,
): Selection | null {
  const groups = groupCourts(courts);
  const group = groups.find((each) => each.courts.some(({ id }) => id === tipo));
  if (!group) return null;
  const court = group.courts.find(({ id }) => id === cancha);
  const serviceIds = court ? [court.id] : group.courts.map(({ id }) => id);
  return {
    serviceIds,
    name: group.label,
    what: [group.label, court?.name].filter(Boolean).join(', '),
    hour: hoursOf(free, serviceIds, turns).find(({ startTime }) => startTime === inicio),
    choice: { turnos: String(turns), ...(court && { cancha: court.id }) },
    only: groups.length === 1,
  };
}

async function selectAppointment(
  businessId: string,
  services: Service[],
  free: FreeByStaff,
  tipo: string,
  { con, inicio }: Search,
): Promise<Selection | null> {
  const service = services.find(({ id }) => id === tipo);
  if (!service) return null;
  const staff = await apiFetch<StaffMember[]>(`/staff/business/${businessId}`);
  const able = staff.filter((member) => doesService(member, tipo));
  const chosen = able.find(({ id }) => id === con);
  const person = chosen ?? (able.length === 1 ? able[0] : undefined);
  const hours = appointmentsOf(
    free.filter(({ serviceId }) => serviceId === tipo),
    chosen?.id ?? null,
  );
  return {
    serviceIds: [tipo],
    staffMemberId: chosen?.id,
    name: service.name,
    what: person ? `${service.name} con ${person.name}` : `${service.name} con quien esté libre`,
    hour: hours.find(({ startTime }) => startTime === inicio),
    choice: chosen ? { con: chosen.id } : {},
    only: services.filter(({ id }) => staff.some((each) => doesService(each, id))).length === 1,
  };
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const { negocio, tipo, inicio, turnos: asked } = search;
  if (!negocio || !tipo || !inicio || Number.isNaN(Date.parse(inicio))) notFound();

  const turns = Math.min(MAX_TURNS, Math.max(1, Math.floor(Number(asked)) || 1));

  const loadedBusiness = apiFetch<Business>(`/businesses/${negocio}`);
  const [business, services, free, known, channels] = await Promise.all([
    loadedBusiness,
    listCourts(negocio),
    // Una hora de madrugada es de la jornada anterior, y eso lo dice el horario.
    loadedBusiness.then((loaded) =>
      apiFetch<FreeByCourt | FreeByStaff>(`/agenda/${negocio}/free`, {
        query: { from: workdayOf(loaded, inicio), days: '1' },
      }),
    ),
    knownCustomer(),
    getChannels(),
  ]).catch((error: unknown) => {
    // El negocio ya no está, o el enlace quedó mal copiado.
    if (error instanceof ApiError && [400, 404].includes(error.status)) notFound();
    throw error;
  });
  const selection = hasStaff(business)
    ? await selectAppointment(negocio, services, free as FreeByStaff, tipo, search)
    : selectCourt(services, free, tipo, turns, search);
  if (!selection) notFound();
  const { hour, what, only } = selection;
  const back = `/negocios/${negocio}?${new URLSearchParams({ tipo, inicio, ...selection.choice })}`;

  const held = hour ? null : await heldAt(negocio, inicio);
  if (held) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-5 py-10">
        <h1 className="titulo-1">Ya apartaste esta hora</h1>
        <p>
          {formatRelativeDay(dayKey(held.startTime))}, {formatTimeRange(held)}
        </p>
        {!held.isDirect ? (
          <>
            <p>
              Te la guardamos hasta las {formatTime(held.expiresAt!)} mientras pagas el anticipo.
            </p>
            <Link href={`/r/${held.link}/pagar`} className={actionClass('primary')}>
              Pagar {formatCents(held.depositCents)}
            </Link>
            <Link href={`/r/${held.link}`} className={actionClass('link')}>
              Ver o cancelar esta reserva
            </Link>
          </>
        ) : (
          <>
            <p>La hora está guardada mientras le pagas al negocio y él lo confirma.</p>
            <Link href={`/r/${held.link}`} className={actionClass('primary')}>
              Ver mi reserva
            </Link>
          </>
        )}
      </div>
    );
  }

  if (!hour) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-5 py-10">
        <h1 className="titulo-1">Esta hora ya no está libre</h1>
        <p className="text-muted-foreground">Otra persona la reservó o ya pasó.</p>
        <Link href={back} className={actionClass('primary')}>
          Ver otras horas
        </Link>
      </div>
    );
  }

  const lateNight = lateNightNote(workdayOf(business, hour.startTime), hour.startTime);
  const refundUntil = new Date(Date.parse(hour.startTime) - DAY_MS);
  const depositCents = depositOf(hour.totalCents, business.depositPercentage);
  const policy =
    depositCents === 0
      ? 'Si no puedes ir, cancela antes de la hora. No tiene costo.'
      : refundUntil > new Date()
        ? `Si cancelas antes del ${formatMoment(refundUntil.toISOString())}, te devuelven el anticipo.`
        : 'Falta menos de un día: si cancelas, el negocio se queda con el anticipo.';

  return (
    <>
      <StepHeader
        back={back}
        title={business.name}
        detail={`${business.address}, ${business.city}`}
        steps={[
          ...(only ? [] : [{ name: 'Qué', chosen: selection.name, href: `/negocios/${negocio}` }]),
          { name: 'Cuándo', chosen: formatTime(hour.startTime), href: back },
          { name: 'Datos' },
        ]}
      />
      <Step>
        <div className="mx-auto max-w-2xl px-5 pt-6 pb-10">
          <BookingForm
            businessId={negocio}
            choice={{
              serviceIds: selection.serviceIds,
              staffMemberId: selection.staffMemberId,
              startTime: hour.startTime,
              turns,
            }}
            depositCents={depositCents}
            totalCents={hour.totalCents}
            policy={policy}
            known={known}
            channels={channels}
            isDirect={business.hasDirectPayment}
            isTrial={IS_TRIAL}
          >
            <h1 className="titulo-1">Revisa y reserva</h1>
            <div className="my-6 flex items-start justify-between gap-3 rounded-tarjeta bg-muted p-4.5">
              <div>
                <p className="titulo-2">
                  {formatRelativeDay(dayKey(hour.startTime))}, {formatTimeRange(hour)}
                </p>
                {lateNight && <p className="font-semibold">{lateNight}</p>}
                <p>{what}</p>
              </div>
              <Link href={back} className={actionClass('link', '-mt-2')}>
                Cambiar
              </Link>
            </div>
          </BookingForm>
        </div>
      </Step>
    </>
  );
}
