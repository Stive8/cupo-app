import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FormError } from '@/components/form-error';
import { Action, actionClass, Detail } from '@/components/kit';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { dayKey, formatCents, formatDateTime, formatTime } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import { listCourts } from '@/lib/server/businesses';
import { requireRole } from '@/lib/server/session';
import { lengthsFrom } from '@/lib/turns';
import type { Business, FreeTurn } from '@/lib/types/api';
import { createBookingAction } from './actions';

export default async function ConfirmBookingPage({
  searchParams,
}: {
  searchParams: Promise<{
    negocio?: string;
    cancha?: string;
    inicio?: string;
    turnos?: string;
    error?: string;
  }>;
}) {
  const { negocio, cancha, inicio, turnos, error } = await searchParams;
  if (!negocio || !cancha || !inicio || Number.isNaN(Date.parse(inicio))) notFound();
  await requireRole('customer');

  const day = dayKey(inicio);
  const [business, courts, free] = await Promise.all([
    apiFetch<Business>(`/businesses/${negocio}`),
    listCourts(negocio),
    apiFetch<{ serviceId: string; turns: FreeTurn[] }[]>(`/agenda/${negocio}/free`, {
      query: { from: day, days: '1' },
    }),
  ]);
  const court = courts.find((each) => each.id === cancha);
  const turns = free.find((each) => each.serviceId === cancha)?.turns ?? [];
  const first = turns.find((turn) => turn.startTime === inicio);
  const length = first && lengthsFrom(first, turns)[Number(turnos ?? 1) - 1];

  if (!court || !length) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-start gap-4 px-5 py-10">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Esta hora ya no está libre
        </h1>
        <p className="text-muted-foreground">{error ?? 'Otra persona la reservó o ya pasó.'}</p>
        <Link href={`/negocios/${negocio}?dia=${day}`} className={actionClass('primary')}>
          Ver otras horas
        </Link>
      </div>
    );
  }

  const deposit = Math.round((length.totalCents * business.depositPercentage) / 100);
  const create = createBookingAction.bind(null, negocio, {
    serviceId: court.id,
    startTime: length.startTime,
    turns: length.turns,
  });

  return (
    <div className="mx-auto max-w-lg px-5 py-10">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Confirma tu reserva</h1>
      <p className="mt-1.5 mb-6 text-muted-foreground">
        {business.name}. {business.address}, {business.city}
      </p>
      <FormError message={error} />
      <div className="my-6 flex flex-col gap-2 border-y py-5">
        <Detail label="Cancha">{court.name}</Detail>
        <Detail label="Cuándo">
          {formatDateTime(length.startTime)} a {formatTime(length.endTime)}
        </Detail>
        <Detail label="Precio">{formatCents(length.totalCents)}</Detail>
        <Detail label="Pagas ahora">{formatCents(deposit)}</Detail>
        <Detail label="Pagas al llegar">{formatCents(length.totalCents - deposit)}</Detail>
      </div>
      <form action={create} className="flex flex-col gap-4">
        <div className="space-y-2">
          <Label htmlFor="notes">Nota para el negocio (opcional)</Label>
          <Textarea id="notes" name="notes" placeholder="Ej.: Necesito balones" maxLength={500} />
        </div>
        <Action type="submit">Continuar al pago</Action>
        <p className="text-center text-[15px] text-muted-foreground">
          Guardamos la hora por 15 minutos mientras pagas el anticipo.
        </p>
      </form>
    </div>
  );
}
