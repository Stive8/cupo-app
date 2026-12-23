import { redirect } from 'next/navigation';
import { StepHeader } from '@/components/booking/step-header';
import { dayKey, formatDateTime, isDay } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import { getBookingByLink } from '@/lib/server/bookings';
import type { MoveOption } from '@/lib/types/api';
import { MovePicker } from './move-picker';

export default async function MoveBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ link: string }>;
  searchParams: Promise<{ dia?: string }>;
}) {
  const booking = await getBookingByLink((await params).link);
  const { link } = booking;
  if (!booking.canChange) redirect(`/r/${link}`);

  const { dia } = await searchParams;
  const today = dayKey(new Date());
  const day = isDay(dia) && dia >= today ? dia : dayKey(booking.startTime);
  const options = await apiFetch<MoveOption[]>(`/bookings/link/${link}/move-options`, {
    query: { day },
  });

  return (
    <>
      <StepHeader back={`/r/${link}`} />
      <h1 className="font-heading text-3xl font-semibold tracking-tight">¿A qué hora la pasas?</h1>
      <p className="mt-1.5 mb-5 text-muted-foreground">
        Tu anticipo se conserva. Ahora está para el{' '}
        {formatDateTime(booking.startTime).toLowerCase()}
      </p>
      <MovePicker
        link={link}
        day={day}
        today={today}
        options={options}
        paidCents={booking.paidCents}
      />
    </>
  );
}
