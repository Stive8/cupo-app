'use client';

import { useState } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { Action, actionClass, Detail, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { formatDateTime, formatPhone, plainText, plural } from '@/lib/format';
import type { BookingView, CustomerSummary } from '@/lib/types/api';
import { whatsappUrl } from './booking-look';
import { BookingSheet } from './booking-sheet';

/** Los clientes salen de las reservas; nadie los registra. */
export function Customers({ customers, now }: { customers: CustomerSummary[]; now: string }) {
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
        <h1 className="font-heading text-3xl leading-[1.15] font-semibold tracking-tight">
          Clientes
        </h1>
        <p className="text-muted-foreground">Se guardan solos con cada reserva.</p>
      </div>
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
                <span className="block text-sm font-semibold text-[#8A2508]">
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
