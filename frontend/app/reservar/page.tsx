import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StepHeader } from '@/components/booking/step-header';
import { actionClass } from '@/components/kit';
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
import { sendsWhatsApp } from '@/lib/server/channels';
import { heldAt } from '@/lib/server/held-booking';
import { getSession } from '@/lib/server/session';
import { depositOf, hoursOf, MAX_TURNS, type FreeByCourt } from '@/lib/turns';
import type { Business, OwnBooking } from '@/lib/types/api';
import { BookingForm } from './booking-form';

export const metadata: Metadata = { title: 'Revisa y reserva | Cupo' };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Quien entró con su celular no vuelve a escribir sus datos. */
async function knownCustomer() {
  const session = await getSession();
  if (session?.role !== 'customer') return { name: '', phone: '' };
  // Es solo una ayuda: con la sesión vencida se puede reservar igual.
  const bookings = await apiFetch<OwnBooking[]>('/bookings/me', { token: session.token }).catch(
    () => [],
  );
  const last = bookings.at(-1)?.customer;
  return { name: last?.fullName ?? '', phone: last?.phone ?? '' };
}

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    negocio?: string;
    tipo?: string;
    cancha?: string;
    inicio?: string;
    turnos?: string;
  }>;
}) {
  const { negocio, tipo, cancha, inicio, turnos: asked } = await searchParams;
  if (!negocio || !tipo || !inicio || Number.isNaN(Date.parse(inicio))) notFound();

  const turns = Math.min(MAX_TURNS, Math.max(1, Math.floor(Number(asked)) || 1));
  const turnos = String(turns);

  const [business, courts, free, known, whatsapp] = await Promise.all([
    apiFetch<Business>(`/businesses/${negocio}`),
    listCourts(negocio),
    apiFetch<FreeByCourt>(`/agenda/${negocio}/free`, {
      query: { from: dayKey(inicio), days: '1' },
    }),
    knownCustomer(),
    sendsWhatsApp(),
  ]).catch((error: unknown) => {
    // El negocio ya no está, o el enlace quedó mal copiado.
    if (error instanceof ApiError && [400, 404].includes(error.status)) notFound();
    throw error;
  });
  const groups = groupCourts(courts);
  const group = groups.find((each) => each.courts.some(({ id }) => id === tipo));
  if (!group) notFound();
  const court = group.courts.find(({ id }) => id === cancha);
  const courtIds = court ? [court.id] : group.courts.map(({ id }) => id);
  const hour = hoursOf(free, courtIds, turns).find(({ startTime }) => startTime === inicio);

  const choice = { tipo, turnos, inicio, ...(court && { cancha: court.id }) };
  const back = `/negocios/${negocio}?${new URLSearchParams(choice)}`;

  const held = hour ? null : await heldAt(negocio, inicio);
  if (held) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-5 py-10">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Ya apartaste esta hora
        </h1>
        <p>
          {formatRelativeDay(dayKey(held.startTime))}, {formatTimeRange(held)}
        </p>
        <p>
          Te la guardamos hasta las {formatTime(held.expiresAt!)}. Solo falta pagar el anticipo.
        </p>
        <Link href={`/r/${held.link}/pagar`} className={actionClass('primary')}>
          Pagar {formatCents(held.depositCents)}
        </Link>
        <Link href={`/r/${held.link}`} className={actionClass('link')}>
          Ver o cancelar esta reserva
        </Link>
      </div>
    );
  }

  if (!hour) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-5 py-10">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Esta hora ya no está libre
        </h1>
        <p className="text-muted-foreground">Otra persona la reservó o ya pasó.</p>
        <Link href={back} className={actionClass('primary')}>
          Ver otras horas
        </Link>
      </div>
    );
  }

  const refundUntil = new Date(Date.parse(hour.startTime) - DAY_MS);
  const policy =
    refundUntil > new Date()
      ? `Si cancelas antes del ${formatMoment(refundUntil.toISOString())}, te devuelven el anticipo.`
      : 'Falta menos de un día: si cancelas, el negocio se queda con el anticipo.';

  return (
    <div className="mx-auto max-w-2xl px-5 pt-3 pb-10">
      <StepHeader back={back}>{groups.length === 1 ? 'Paso 2 de 2' : 'Paso 3 de 3'}</StepHeader>
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Revisa y reserva</h1>
      <div className="my-6 flex items-start justify-between gap-3 rounded-[14px] bg-accent p-4">
        <div>
          <p className="font-heading text-xl leading-snug font-semibold">
            {formatRelativeDay(dayKey(hour.startTime))}, {formatTimeRange(hour)}
          </p>
          <p>{[group.label, court?.name].filter(Boolean).join(', ')}</p>
          <p className="text-muted-foreground">
            {business.name}, {business.address}
          </p>
        </div>
        <Link href={back} className={actionClass('link', '-mt-2')}>
          Cambiar
        </Link>
      </div>
      <BookingForm
        choice={{ serviceIds: courtIds, startTime: hour.startTime, turns }}
        depositCents={depositOf(hour.totalCents, business.depositPercentage)}
        totalCents={hour.totalCents}
        policy={policy}
        known={known}
        sendsWhatsApp={whatsapp}
      />
    </div>
  );
}
