'use client';

import { useState } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { Action, actionClass, Detail, Segmented, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { formatDateTime, formatPhone, plainText, plural } from '@/lib/format';
import type {
  BookingView,
  CustomerSummary,
  LapsedCustomer,
  ManagedBusiness,
} from '@/lib/types/api';
import { whatsappUrl } from '@/lib/booking-text';
import { BookingSheet } from './booking-sheet';
import { Lapsed } from './lapsed';

const VIEWS = [
  ['all', 'Todos'],
  ['lapsed', 'Dejaron de venir'],
] as const;

/** Los clientes salen de las reservas; nadie los registra. */
export function Customers({
  business,
  customers,
  lapsed,
  now,
}: {
  business: ManagedBusiness;
  customers: CustomerSummary[];
  /** Los que dejaron de venir; null sin Reservanza Premium. */
  lapsed: LapsedCustomer[] | null;
  now: string;
}) {
  const [view, setView] = useState<'all' | 'lapsed'>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CustomerSummary | null>(null);
  const [booking, setBooking] = useState<BookingView | null>(null);

  const text = plainText(search);
  const digits = search.replace(/\D/g, '');
  const found = customers.filter(
    (customer) =>
      plainText(customer.fullName).includes(text) ||
      (digits !== '' && customer.phone?.includes(digits)),
  );

  return (
    <>
      <div>
        <h1 className="titulo-1">
          Clientes
        </h1>
        <p className="text-muted-foreground">Se guardan solos con cada reserva.</p>
      </div>
      {(lapsed || business.isOwner) && customers.length > 0 && (
        <div>
          <Segmented
            label="Qué clientes ver"
            value={view}
            options={VIEWS}
            onChange={setView}
          />
        </div>
      )}
      {view === 'lapsed' ? (
        <Lapsed business={business} customers={lapsed} />
      ) : (
        <>
      <TextField
        label="Buscar cliente"
        hideLabel
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Busca por nombre o celular"
      />
      <div>
        {found.map((customer) => (
          <button
            key={customer.key}
            type="button"
            onClick={() => setSelected(customer)}
            className="flex min-h-16 w-full cursor-pointer items-center gap-4 border-b py-3.5 text-left outline-none hover:bg-muted/60 focus-visible:bg-accent"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{customer.fullName}</span>
              <span className="block text-[15px] text-muted-foreground">
                {customer.phone ? formatPhone(customer.phone) : 'Sin celular'}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-semibold">
                {plural(customer.bookings, 'reserva', 'reservas')}
              </span>
              {customer.noShows > 0 && (
                <span className="block text-sm font-semibold text-destructive">
                  No llegó {plural(customer.noShows, 'vez', 'veces')}
                </span>
              )}
            </span>
            <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        ))}
      </div>
      {found.length === 0 && (
        <p className="text-lg text-muted-foreground">
          {customers.length
            ? 'Nadie con ese nombre o celular.'
            : 'Aún no hay clientes. Aparecen aquí con la primera reserva.'}
        </p>
      )}
        </>
      )}

      {selected && !booking && (
        <Sheet
          title={selected.fullName}
          description={selected.phone ? formatPhone(selected.phone) : 'Sin celular'}
          onClose={() => setSelected(null)}
        >
          <div className="flex flex-col gap-1.5">
            <Detail label="Reservas">{selected.bookings}</Detail>
            <Detail label="No llegó">
              {selected.noShows ? plural(selected.noShows, 'vez', 'veces') : 'Nunca'}
            </Detail>
            <Detail label="Próxima">
              {selected.next ? formatDateTime(selected.next.startTime) : 'Sin reservas'}
            </Detail>
          </div>
          {selected.phone && (
            <a
              href={whatsappUrl(selected.phone)}
              target="_blank"
              rel="noreferrer"
              className={actionClass('primary')}
            >
              Escribir por WhatsApp
            </a>
          )}
          {selected.next && (
            <Action variant="secondary" onClick={() => setBooking(selected.next)}>
              Ver su próxima reserva
            </Action>
          )}
        </Sheet>
      )}
      {booking && (
        <BookingSheet
          booking={booking}
          now={now}
          onClose={() => {
            setBooking(null);
            setSelected(null);
          }}
        />
      )}
    </>
  );
}
