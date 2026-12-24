'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BottomBar } from '@/components/booking/bottom-bar';
import { GoLink } from '@/components/nav/going';
import { HourGrid } from '@/components/booking/hour-grid';
import { actionClass, Chip, SelectField } from '@/components/kit';
import { WeekStrip } from '@/components/week-strip';
import type { CourtGroup } from '@/lib/courts';
import {
  addDays,
  formatCents,
  formatDuration,
  formatRelativeDay,
  formatShortRange,
} from '@/lib/format';
import { startsOf, type Schedule } from '@/lib/schedule';
import { hoursOf, MAX_ADVANCE_DAYS, MAX_TURNS, type FreeByCourt } from '@/lib/turns';
import { cn } from '@/lib/utils';

export interface Choice {
  turns: number;
  /** Null si le sirve cualquiera. */
  courtId: string | null;
  startTime: string | null;
}

/** Cuánto tiempo, en qué cancha, qué día y a qué hora. */
export function TurnPicker({
  business,
  group,
  day: loadedDay,
  today,
  free,
  initial,
}: {
  business: Schedule & { id: string };
  group: CourtGroup;
  day: string;
  today: string;
  free: FreeByCourt;
  initial: Choice;
}) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [day, selectDay] = useOptimistic(loadedDay);
  const [{ turns, courtId, startTime }, setChoice] = useState(initial);

  const courtIds = courtId ? [courtId] : group.courts.map(({ id }) => id);
  const hours = hoursOf(free, courtIds, turns);
  const chosen = hours.find((hour) => hour.startTime === startTime);
  const court = group.courts.find(({ id }) => id === courtId);

  const linkWith = (path: string, values: Record<string, string | null>) => {
    const query = Object.entries({
      tipo: group.id,
      turnos: String(turns),
      cancha: courtId,
      ...values,
    }).flatMap(([key, value]) => (value ? [[key, value]] : []));
    return `${path}?${new URLSearchParams(query)}`;
  };

  function changeDay(next: string) {
    startLoading(() => {
      selectDay(next);
      setChoice((choice) => ({ ...choice, startTime: null }));
      router.push(linkWith(`/negocios/${business.id}`, { dia: next }), { scroll: false });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div
        role="group"
        aria-label="¿Cuánto tiempo?"
        className="grid grid-cols-3 gap-0.5 rounded-boton bg-muted p-1"
      >
        {Array.from({ length: MAX_TURNS }, (_, i) => i + 1).map((count) => (
          <Chip
            key={count}
            selected={count === turns}
            className="rounded-hora border-2 border-transparent hover:border-line aria-pressed:border-primary aria-pressed:bg-background aria-pressed:text-primary"
            onClick={() => setChoice((choice) => ({ ...choice, turns: count }))}
          >
            {formatDuration(count * group.durationMinutes)}
          </Chip>
        ))}
      </div>
      {group.courts.length > 1 && (
        <SelectField
          label="Cancha"
          value={courtId ?? ''}
          onChange={({ target }) =>
            setChoice((choice) => ({ ...choice, courtId: target.value || null }))
          }
        >
          <option value="">Cualquiera que esté libre</option>
          {group.courts.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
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
        <h2 className="titulo-2">{formatRelativeDay(day, today)}</h2>
        <HourGrid
          day={loadedDay}
          hours={hours}
          allStarts={startsOf(business, loadedDay, {
            every: group.durationMinutes,
            lasts: group.durationMinutes * turns,
          })}
          selected={startTime}
          onNextDay={
            day < addDays(today, MAX_ADVANCE_DAYS) ? () => changeDay(addDays(day, 1)) : undefined
          }
          onSelect={(start) => setChoice((choice) => ({ ...choice, startTime: start }))}
        />
      </div>

      {chosen && !loading && (
        <BottomBar
          title={formatShortRange(chosen)}
          detail={[formatCents(chosen.totalCents), court?.name].filter(Boolean).join('. ')}
        >
          <GoLink
            way="seguir"
            href={linkWith('/reservar', { negocio: business.id, inicio: chosen.startTime })}
            className={actionClass('primary')}
          >
            Continuar
          </GoLink>
        </BottomBar>
      )}
    </div>
  );
}
