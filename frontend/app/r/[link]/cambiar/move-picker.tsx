'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BottomBar } from '@/components/booking/bottom-bar';
import { HourGrid } from '@/components/booking/hour-grid';
import { Action, ErrorText, Note } from '@/components/kit';
import { useSubmit } from '@/components/panel/use-submit';
import { WeekStrip } from '@/components/week-strip';
import { addDays, formatCents, formatRelativeDay, formatTimeRange } from '@/lib/format';
import { MAX_ADVANCE_DAYS } from '@/lib/turns';
import type { MoveOption } from '@/lib/types/api';
import { cn } from '@/lib/utils';
import { moveBooking } from '../actions';

export function MovePicker({
  link,
  day: loadedDay,
  today,
  safeFrom,
  options,
  paidCents,
}: {
  link: string;
  day: string;
  today: string;
  /** Antes de este momento ya no se puede volver a cambiar ni recuperar el anticipo; null si no hubo. */
  safeFrom: string | null;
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
      <WeekStrip
        day={day}
        today={today}
        onlyFuture
        lastDay={addDays(today, MAX_ADVANCE_DAYS)}
        onChange={changeDay}
      />
      <div
        className={cn('flex flex-col gap-5 transition-opacity', loading && 'opacity-50')}
        aria-busy={loading}
      >
        <h2 className="letrero-2">{formatRelativeDay(day, today)}</h2>
        <HourGrid
          day={loadedDay}
          hours={options}
          selected={startTime}
          onSelect={setStartTime}
          onNextDay={
            day < addDays(today, MAX_ADVANCE_DAYS) ? () => changeDay(addDays(day, 1)) : undefined
          }
        />
      </div>
      {chosen && safeFrom && chosen.startTime <= safeFrom && (
        <Note>
          Falta menos de un día para esta hora: si la eliges, ya no podrás cambiarla ni recuperar el
          anticipo si cancelas.
        </Note>
      )}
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
