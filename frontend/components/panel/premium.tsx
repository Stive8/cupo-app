'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { actionClass } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { dayKey, daysBetween, formatDate, plural } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Días antes de vencer en los que se avisa. */
const NOTICE_DAYS = 7;

interface Premium {
  businessId: string;
  isOwner: boolean;
  isPremium: boolean;
}

const PremiumContext = createContext<Premium>({ businessId: '', isOwner: false, isPremium: false });

export function PremiumProvider({ children, ...value }: Premium & { children: ReactNode }) {
  return <PremiumContext value={value}>{children}</PremiumContext>;
}

export const usePremium = () => useContext(PremiumContext);

/** Marca lo que es de Premium. A quien ya lo tiene no hace falta decírselo. */
export function PremiumTag() {
  if (usePremium().isPremium) return null;
  return (
    <span className="rounded-md bg-primary px-2 py-0.5 text-sm font-semibold text-primary-foreground no-underline">
      Premium
    </span>
  );
}

/** Qué se gana con una función de Premium, en el sitio donde se usaría. */
export function PremiumTeaser({ children, className }: { children: ReactNode; className?: string }) {
  const { businessId, isOwner } = usePremium();
  return (
    <div className={cn('flex max-w-[680px] flex-col items-start gap-3 rounded-tarjeta bg-accent p-5', className)}>
      <PremiumTag />
      <p className="text-[17px]">{children}</p>
      {isOwner && (
        <GoLink href={`/panel/${businessId}/premium`} className={actionClass('primary')}>
          Conocer Reservanza Premium
        </GoLink>
      )}
    </div>
  );
}

/** Los últimos días, para que no se apague de sorpresa. */
export function PremiumNotice({
  businessId,
  until,
  now,
}: {
  businessId: string;
  until: string;
  now: string;
}) {
  const days = daysBetween(dayKey(now), dayKey(until));
  if (days > NOTICE_DAYS) return null;
  const left = days < 1 ? 'hoy' : days === 1 ? 'mañana' : `en ${plural(days, 'día', 'días')}`;
  return (
    <p className="rounded-boton bg-notice px-4 py-3 text-notice-foreground">
      Tu Reservanza Premium termina {left}, el {formatDate(until)}. Tus reservas y tus datos siguen igual.{' '}
      <GoLink
        href={`/panel/${businessId}/premium`}
        className="font-semibold underline underline-offset-[3px]"
      >
        Ver mi plan
      </GoLink>
    </p>
  );
}
