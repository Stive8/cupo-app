'use client';

import { useOptimistic, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { UsersIcon } from 'lucide-react';
import { BottomBar } from '@/components/booking/bottom-bar';
import { GoLink } from '@/components/nav/going';
import { HourGrid } from '@/components/booking/hour-grid';
import { actionClass } from '@/components/kit';
import { StaffAvatar } from '@/components/staff-avatar';
import { WeekStrip } from '@/components/week-strip';
import { addDays, formatCents, formatRelativeDay, formatTimeRange } from '@/lib/format';
import { appointmentsOf, MAX_ADVANCE_DAYS, type FreeByStaff } from '@/lib/turns';
import { cn } from '@/lib/utils';

/** Con quién, qué día y a qué hora. */
export function AppointmentPicker({
  businessId,
  serviceId,
  staff,
  day: loadedDay,
  today,
  free,
  initial,
}: {
  businessId: string;
  serviceId: string;
  /** Quienes hacen el servicio; `position` es su puesto entre todos, para el color. */
  staff: { id: string; name: string; position: number }[];
  day: string;
  today: string;
  free: FreeByStaff;
  /** `staffId` null: con cualquiera. */
  initial: { staffId: string | null; startTime: string | null };
}) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [day, selectDay] = useOptimistic(loadedDay);
  const [{ staffId, startTime }, setChoice] = useState(initial);

  const hours = appointmentsOf(free, staffId);
  const chosen = hours.find((hour) => hour.startTime === startTime);
  const person = staff.length === 1 ? staff[0] : staff.find(({ id }) => id === staffId);
  const lastDay = addDays(today, MAX_ADVANCE_DAYS);

  const linkWith = (path: string, values: Record<string, string>) =>
    `${path}?${new URLSearchParams({
      tipo: serviceId,
      ...(staffId && { con: staffId }),
      ...values,
    })}`;

  function changeDay(next: string) {
    startLoading(() => {
      selectDay(next);
      setChoice((choice) => ({ ...choice, startTime: null }));
      router.push(linkWith(`/negocios/${businessId}`, { dia: next }), { scroll: false });
    });
  }

  const choose = (id: string | null) => setChoice((choice) => ({ ...choice, staffId: id }));

  return (
    <div className="flex flex-col gap-5">
      {staff.length === 1 ? (
        <p>
          Te atiende <strong>{staff[0].name}</strong>.
        </p>
      ) : (
        <div role="group" aria-label="¿Con quién?">
          <p className="mb-1.5 font-semibold">¿Con quién?</p>
          <div className="-mx-5 flex gap-1 overflow-x-auto px-5 py-0.5 [scrollbar-width:none]">
            <Person name="Cualquiera" selected={!staffId} onClick={() => choose(null)}>
              <span className="grid size-13 place-items-center rounded-full bg-muted-foreground text-white">
                <UsersIcon className="size-6" aria-hidden="true" />
              </span>
            </Person>
            {staff.map(({ id, name, position }) => (
              <Person key={id} name={name} selected={id === staffId} onClick={() => choose(id)}>
                <StaffAvatar name={name} position={position} className="size-13 text-[19px]" />
              </Person>
            ))}
          </div>
        </div>
      )}
      <WeekStrip day={day} today={today} onlyFuture lastDay={lastDay} onChange={changeDay} />
      <div
        className={cn('flex flex-col gap-5 transition-opacity', loading && 'opacity-50')}
        aria-busy={loading}
      >
        <h2 className="letrero-2">{formatRelativeDay(day, today)}</h2>
        <HourGrid
          day={loadedDay}
          hours={hours}
          selected={startTime}
          hidePrice
          empty={
            person && staff.length > 1
              ? `${person.name} no tiene horas libres este día.`
              : undefined
          }
          onNextDay={day < lastDay ? () => changeDay(addDays(day, 1)) : undefined}
          onSelect={(start) => setChoice((choice) => ({ ...choice, startTime: start }))}
        />
      </div>

      {chosen && !loading && (
        <BottomBar
          title={formatTimeRange(chosen)}
          detail={`${formatCents(chosen.totalCents)}. Con ${person?.name ?? 'quien esté libre'}`}
        >
          <GoLink
            way="seguir"
            href={linkWith('/reservar', { negocio: businessId, inicio: chosen.startTime })}
            className={actionClass('primary')}
          >
            Continuar
          </GoLink>
        </BottomBar>
      )}
    </div>
  );
}

function Person({
  name,
  selected,
  onClick,
  children,
}: {
  name: string;
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className="flex w-23.5 shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-[14px] border border-transparent px-1 py-2.5 text-center text-[15px] leading-tight font-semibold outline-none hover:border-line focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:shadow-[inset_0_0_0_1px_var(--primary)]"
    >
      {children}
      <span className="line-clamp-2 w-full break-words">{name}</span>
    </button>
  );
}
