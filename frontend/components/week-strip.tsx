'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { RoundButton } from '@/components/kit';
import { holidayOf } from '@/lib/holidays';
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
  const holiday = holidayOf(day);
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
      <div className="grid grid-cols-7 gap-0.5">
        {days.map((each) => {
          const { weekday, number } = formatDayParts(each);
          const dayHoliday = holidayOf(each);
          return (
            <button
              key={each}
              type="button"
              disabled={lastDay !== undefined && each > lastDay}
              aria-pressed={each === day}
              aria-label={[formatDay(each, today), dayHoliday && 'festivo'].filter(Boolean).join(', ')}
              onClick={() => onChange(each)}
              className="relative min-h-17 cursor-pointer rounded-xl pt-1.5 pb-3 text-center transition-[background-color,scale] duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-95 disabled:cursor-default disabled:opacity-35 aria-pressed:bg-primary aria-pressed:text-white"
            >
              <span className="block text-[15px] leading-tight">{weekday}</span>
              <span className="titulo mt-0.5 block text-[19px] leading-tight tracking-normal">{number}</span>
              {dayHoliday && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 left-1/2 block size-1.5 -translate-x-1/2 rounded-full bg-current"
                />
              )}
            </button>
          );
        })}
      </div>
      {holiday && <p className="mt-2 text-muted-foreground">Festivo: {holiday}</p>}
    </div>
  );
}
