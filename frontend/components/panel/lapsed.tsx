'use client';

import { actionClass } from '@/components/kit';
import { dayKey, daysBetween, plural } from '@/lib/format';
import type { LapsedCustomer, ManagedBusiness } from '@/lib/types/api';
import { whatsappUrl } from './booking-look';
import { PremiumTeaser } from './premium';

const DAYS_IN_MONTH = 30;

function timeSince(last: string): string {
  const days = daysBetween(dayKey(last), dayKey(new Date()));
  return days < 2 * DAYS_IN_MONTH
    ? `hace ${days} días`
    : `hace ${Math.floor(days / DAYS_IN_MONTH)} meses`;
}

/** Clientes frecuentes que no han vuelto en un mes, con el mensaje ya escrito. */
export function Lapsed({
  business,
  customers,
}: {
  business: ManagedBusiness;
  /** Null sin Cupo Premium. */
  customers: LapsedCustomer[] | null;
}) {
  if (!customers) {
    return (
      <PremiumTeaser>
        Mira quién venía seguido y lleva más de un mes sin volver, y escríbele por WhatsApp con el
        mensaje ya listo.
      </PremiumTeaser>
    );
  }

  function write({ fullName, phone }: LapsedCustomer) {
    const link =
      business.status === 'active'
        ? ` Aquí ves qué horas hay libres: ${window.location.origin}/negocios/${business.id}`
        : '';
    const text = `Hola, ${fullName.split(' ')[0]}. Te escribo de ${business.name}. Hace rato no vienes y nos gustaría verte otra vez.${link}`;
    window.open(`${whatsappUrl(phone)}?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer');
  }

  return (
    <div>
      <p className="text-muted-foreground">
        Vinieron dos veces o más, llevan más de un mes sin volver y no tienen nada apartado.
      </p>
      {customers.map((customer) => (
        <div
          key={customer.key}
          className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b py-3.5"
        >
          <span className="min-w-0">
            <span className="block truncate font-bold">{customer.fullName}</span>
            <span className="block text-[15px] text-muted-foreground">
              Vino {plural(customer.visits, 'vez', 'veces')}. La última, {timeSince(customer.last)}:{' '}
              {customer.serviceName}
            </span>
          </span>
          <button type="button" className={actionClass('secondary')} onClick={() => write(customer)}>
            Escribirle
          </button>
        </div>
      ))}
      {customers.length === 0 && (
        <p className="pt-4 text-lg">Nadie por ahora. Tus clientes frecuentes siguen viniendo.</p>
      )}
    </div>
  );
}
