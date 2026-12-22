'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatCents, formatDayParts, formatTime, groupByDay } from '@/lib/format';
import type { AvailabilitySlot, Service } from '@/lib/types/api';

interface SlotPickerProps {
  slots: AvailabilitySlot[];
  services: Service[];
  businessId: string;
}

export function SlotPicker({ slots, services, businessId }: SlotPickerProps) {
  const available = slots.filter((slot) => slot.status === 'available');
  const groups = new Map(groupByDay(available));
  const days = Array.from(groups.keys());

  const [selectedDay, setSelectedDay] = useState<string | null>(days[0] ?? null);

  if (available.length === 0) {
    return <p className="text-sm text-muted-foreground">No hay horarios disponibles por ahora.</p>;
  }

  const servicesById = new Map(services.map((service) => [service.id, service]));
  const dayTimes = groups.get(selectedDay ?? days[0]) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {days.map((day) => {
          const { weekday, day: dayNumber } = formatDayParts(groups.get(day)![0].startTime);
          const active = day === (selectedDay ?? days[0]);
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={
                'flex flex-col items-center gap-0.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ' +
                (active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-foreground hover:bg-muted')
              }
            >
              <span className="uppercase opacity-70">{weekday}</span>
              <span className="font-heading text-base">{dayNumber}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        {dayTimes.map((slot) => {
          const service = servicesById.get(slot.serviceId);
          return (
            <Link
              key={slot.id}
              href={`/reservar/${slot.id}?businessId=${businessId}`}
              className="flex flex-col items-start gap-0.5 rounded-xl border border-border bg-background px-3.5 py-2 text-sm transition-colors hover:border-primary hover:bg-accent"
            >
              <span className="font-medium">{formatTime(slot.startTime)}</span>
              {service && (
                <span className="text-xs text-muted-foreground">
                  {service.name} · {formatCents(service.priceCents, service.currency)}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
