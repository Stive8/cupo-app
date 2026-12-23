'use client';

import { useOptimistic, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { actionClass, Chip, Option } from '@/components/kit';
import { WeekStrip } from '@/components/week-strip';
import { courtKind } from '@/lib/courts';
import {
  formatCents,
  formatDuration,
  formatRelativeDay,
  formatTime,
  formatTimeRange,
  minutesBetween,
} from '@/lib/format';
import { lengthsFrom } from '@/lib/turns';
import type { FreeTurn, Service } from '@/lib/types/api';
import { cn } from '@/lib/utils';

/** Día, hora y cuánto tiempo, en ese orden. */
export function TurnPicker({
  businessId,
  day: loadedDay,
  today,
  courts,
  free,
  depositPercentage,
}: {
  businessId: string;
  day: string;
  today: string;
  courts: Service[];
  free: { serviceId: string; turns: FreeTurn[] }[];
  depositPercentage: number;
}) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [day, selectDay] = useOptimistic(loadedDay);
  const [choice, setChoice] = useState<{ serviceId: string; startTime: string } | null>(null);
  const [count, setCount] = useState(1);

  const turnsOf = (serviceId: string) =>
    free.find((each) => each.serviceId === serviceId)?.turns ?? [];
  const court = courts.find((each) => each.id === choice?.serviceId);
  const turns = court ? turnsOf(court.id) : [];
  const first = turns.find((turn) => turn.startTime === choice?.startTime);
  const lengths = first ? lengthsFrom(first, turns) : [];
  const chosen = lengths[Math.min(count, lengths.length) - 1];

  function changeDay(next: string) {
    startLoading(() => {
      selectDay(next);
      setChoice(null);
      router.push(`/negocios/${businessId}?dia=${next}`, { scroll: false });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <WeekStrip day={day} today={today} onlyFuture onChange={changeDay} />
      <div
        className={cn('flex flex-col gap-5 transition-opacity', loading && 'opacity-50')}
        aria-busy={loading}
      >
        <h3 className="font-heading text-xl font-semibold">{formatRelativeDay(day, today)}</h3>
        {free.every((each) => each.turns.length === 0) && (
          <p className="text-muted-foreground">No quedan horas libres este día. Prueba con otro.</p>
        )}
        {courts
          .filter(({ id }) => turnsOf(id).length > 0)
          .map(({ id, name, kind, durationMinutes }) => (
            <div key={id}>
              <p className="mb-2">
                <strong>{name}</strong>{' '}
                <span className="text-muted-foreground">
                  {courtKind(kind).label}, {formatDuration(durationMinutes)}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {turnsOf(id).map((turn) => {
                  const selected = choice?.serviceId === id && choice.startTime === turn.startTime;
                  return (
                    <Chip
                      key={turn.startTime}
                      selected={selected}
                      onClick={() => {
                        setChoice({ serviceId: id, startTime: turn.startTime });
                        setCount(1);
                      }}
                      className="py-1.5 text-left leading-tight"
                    >
                      {formatTime(turn.startTime)}
                      <span
                        className={cn(
                          'block text-[13px] font-normal',
                          !selected && 'text-muted-foreground',
                        )}
                      >
                        {formatCents(turn.priceCents)}
                      </span>
                    </Chip>
                  );
                })}
              </div>
            </div>
          ))}
      </div>

      {court && chosen && (
        <div className="sticky bottom-0 -mx-5 flex flex-col gap-3 border-t bg-background px-5 py-4 sm:mx-0 sm:rounded-t-2xl sm:border-x">
          <p>
            <strong>{court.name}</strong>, {formatTimeRange(chosen)}
          </p>
          {lengths.length > 1 && (
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="¿Cuánto tiempo?">
              {lengths.map((length) => (
                <Option
                  key={length.turns}
                  selected={length === chosen}
                  onClick={() => setCount(length.turns)}
                  className="px-1.5 py-2 text-center font-bold"
                >
                  {formatDuration(minutesBetween(length))}
                </Option>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <p className="leading-tight">
              <strong className="text-lg">{formatCents(chosen.totalCents)}</strong>
              <span className="block text-[15px] text-muted-foreground">
                Apartas con {formatCents(Math.round((chosen.totalCents * depositPercentage) / 100))}
              </span>
            </p>
            <Link
              href={`/reservar?${new URLSearchParams({
                negocio: businessId,
                cancha: court.id,
                inicio: chosen.startTime,
                turnos: String(chosen.turns),
              })}`}
              className={actionClass('primary')}
            >
              Reservar
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
