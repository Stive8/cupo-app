import { redirect } from 'next/navigation';
import { StepHeader } from '@/components/booking/step-header';
import { bookedName } from '@/lib/booking-text';
import { addDays, formatDateTime, isDay } from '@/lib/format';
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
  const today = booking.businessToday;
  const isOpen = isDay(dia) && dia >= today && dia <= addDays(today, MAX_ADVANCE_DAYS);
  const day = isOpen ? dia : booking.day;
  const options = await apiFetch<MoveOption[]>(`/bookings/link/${link}/move-options`, {
    query: { day },
  });

  return (
    <>
      <StepHeader back={`/r/${link}`} title={booking.businessName} detail={bookedName(booking)} />
      <div className="mx-auto max-w-2xl px-5 pt-6 pb-10">
        <h1 className="titulo-1">¿A qué hora la pasas?</h1>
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
      </div>
    </>
  );
}
