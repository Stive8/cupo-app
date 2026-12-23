import { redirect } from 'next/navigation';
import { StepHeader } from '@/components/booking/step-header';
import { addDays, dayKey, formatDateTime, isDay } from '@/lib/format';
import { apiFetch } from '@/lib/server/api';
import { getBookingByLink } from '@/lib/server/bookings';
import { MAX_ADVANCE_DAYS } from '@/lib/turns';
import type { MoveOption } from '@/lib/types/api';
import { MovePicker } from './move-picker';

const DAY_MS = 24 * 60 * 60 * 1000;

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
  const now = new Date();
  const today = dayKey(now);
  const isOpen = isDay(dia) && dia >= today && dia <= addDays(today, MAX_ADVANCE_DAYS);
  const day = isOpen ? dia : dayKey(booking.startTime);
  const options = await apiFetch<MoveOption[]>(`/bookings/link/${link}/move-options`, {
    query: { day },
  });

  return (
    <>
      <StepHeader back={`/r/${link}`} />
      <h1 className="font-heading text-3xl font-semibold tracking-tight">¿A qué hora la pasas?</h1>
      <p className="mt-1.5 mb-5 text-muted-foreground">
        {booking.paidCents > 0 && 'Tu anticipo se conserva. '}
        {booking.staffName && `Sigue siendo con ${booking.staffName}. `}
        Ahora está para el {formatDateTime(booking.startTime).toLowerCase()}
      </p>
      <MovePicker
        link={link}
        day={day}
        today={today}
        safeFrom={
          booking.depositCents > 0 ? new Date(now.getTime() + DAY_MS).toISOString() : null
        }
        options={options}
        paidCents={booking.paidCents}
      />
    </>
  );
}
