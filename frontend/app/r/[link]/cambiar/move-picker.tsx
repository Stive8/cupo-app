'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BottomBar } from '@/components/booking/bottom-bar';
import { HourGrid } from '@/components/booking/hour-grid';
import { Action, ErrorText } from '@/components/kit';
import { useSubmit } from '@/components/panel/use-submit';
import { WeekStrip } from '@/components/week-strip';
import { formatCents, formatRelativeDay, formatTimeRange } from '@/lib/format';
import type { MoveOption } from '@/lib/types/api';
import { cn } from '@/lib/utils';
import { moveBooking } from '../actions';

export function MovePicker({
  link,
  day: loadedDay,
  today,
  options,
  paidCents,
}: {
  link: string;
  day: string;
  today: string;
  options: MoveOption[];
  paidCents: number;
}) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [day, selectDay] = useOptimistic(loadedDay);
  const [startTime, setStartTime] = useState<string | null>(null);
  const { pending, error, submit } = useSubmit();
  const chosen = options.find((option) => option.startTime === startTime);

  function changeDay(next: string) {
    startLoading(() => {
      selectDay(next);
      setStartTime(null);
      router.push(`/r/${link}/cambiar?dia=${next}`, { scroll: false });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <WeekStrip day={day} today={today} onlyFuture onChange={changeDay} />
      <div
        className={cn('flex flex-col gap-5 transition-opacity', loading && 'opacity-50')}
        aria-busy={loading}
      >
        <h2 className="font-heading text-xl font-semibold">{formatRelativeDay(day, today)}</h2>
        <HourGrid hours={options} selected={startTime} onSelect={setStartTime} />
      </div>
      <ErrorText>{error}</ErrorText>
      {chosen && !loading && (
        <BottomBar
          title={formatTimeRange(chosen)}
          detail={`Al llegar pagas ${formatCents(chosen.totalCents - paidCents)}`}
        >
          <Action
            disabled={pending}
            onClick={() =>
              submit(
                () => moveBooking(link, chosen.serviceId, chosen.startTime),
                () => {},
              )
            }
          >
            {pending ? 'Cambiando…' : 'Cambiar'}
          </Action>
        </BottomBar>
      )}
    </div>
  );
}
