'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { RoundButton } from '@/components/kit';
import { addDays, daysBetween, formatDay, formatDayParts, formatMonth } from '@/lib/format';

const WEEK = 7;

/** Siete días a partir de hoy, con flechas para ir más lejos. */
export function WeekStrip({
  day,
  today,
  onChange,
  onlyFuture,
  lastDay,
}: {
  day: string;
  today: string;
  onChange: (day: string) => void;
  onlyFuture?: boolean;
  /** Hasta dónde se puede elegir; sin límite si no se envía. */
  lastDay?: string;
}) {
  const start = addDays(today, Math.floor(daysBetween(today, day) / WEEK) * WEEK);
  const days = Array.from({ length: WEEK }, (_, i) => addDays(start, i));
  const months = [...new Set([formatMonth(start), formatMonth(days[WEEK - 1])])].join(' y ');

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="font-semibold first-letter:uppercase">{months}</p>
        <div className="flex items-center gap-2">
          {start !== today && (
            <button
              type="button"
              onClick={() => onChange(today)}
              className="min-h-11 cursor-pointer px-2 font-semibold text-primary underline underline-offset-[3px]"
            >
              Volver a hoy
            </button>
          )}
          <RoundButton
            aria-label="Semana anterior"
            disabled={onlyFuture && start === today}
            onClick={() => onChange(addDays(start, -WEEK))}
          >
            <ChevronLeftIcon className="size-5" />
          </RoundButton>
          <RoundButton
            aria-label="Semana siguiente"
            disabled={lastDay !== undefined && addDays(start, WEEK) > lastDay}
            onClick={() => onChange(addDays(start, WEEK))}
          >
            <ChevronRightIcon className="size-5" />
          </RoundButton>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((each) => {
          const { weekday, number } = formatDayParts(each);
          return (
            <button
              key={each}
              type="button"
              disabled={lastDay !== undefined && each > lastDay}
              aria-pressed={each === day}
              aria-label={formatDay(each, today)}
              onClick={() => onChange(each)}
              className="min-h-[58px] cursor-pointer rounded-[10px] border border-[#C9D2CB] py-2 text-center outline-none hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-default disabled:opacity-35 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              <span className="block text-[13px]">{weekday}</span>
              <span className="block text-lg leading-tight font-bold">{number}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
