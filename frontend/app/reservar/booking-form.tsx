'use client';

import { useState, type FormEvent } from 'react';
import { PhoneField } from '@/components/booking/phone-field';
import { Action, ErrorText, TextField } from '@/components/kit';
import { AcceptTerms } from '@/components/nav/accept-terms';
import { useSubmit } from '@/components/panel/use-submit';
import { formatCents, formatPhone, isPhone } from '@/lib/format';
import { createBooking, type NewBooking } from './actions';

export function BookingForm({
  choice,
  depositCents,
  totalCents,
  policy,
  known,
  sendsWhatsApp,
}: {
  choice: Pick<NewBooking, 'serviceIds' | 'startTime' | 'turns'>;
  depositCents: number;
  totalCents: number;
  policy: string;
  /** Los datos de su última reserva, si entró con su celular. */
  known: { name: string; phone: string };
  sendsWhatsApp: boolean;
}) {
  const [name, setName] = useState(known.name);
  const [phone, setPhone] = useState(formatPhone(known.phone));
  const { pending, error, setError, submit } = useSubmit();

  function book(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe tu nombre');
    if (!isPhone(phone)) return setError('Escribe un celular de 10 dígitos que empiece por 3');
    submit(
      () => createBooking({ ...choice, totalCents, customerName: name, customerPhone: phone }),
      () => {},
    );
  }

  return (
    <form onSubmit={book} className="flex flex-col gap-5" noValidate>
      <TextField
        label="Tu nombre"
        name="name"
        autoComplete="name"
        maxLength={120}
        value={name}
        onChange={({ target }) => setName(target.value)}
      />
      <div>
        <PhoneField value={phone} onChange={setPhone} />
        <p className="mt-1.5 text-[15px] text-muted-foreground">
          {sendsWhatsApp
            ? 'Ahí te llega la confirmación por WhatsApp.'
            : 'Con este número vuelves a encontrar tu reserva.'}{' '}
          No necesitas contraseña.
        </p>
      </div>
      <div className="flex flex-col gap-1.5 border-t pt-4">
        <p className="flex justify-between font-bold">
          <span>Pagas ahora</span>
          <span>{formatCents(depositCents)}</span>
        </p>
        {totalCents > depositCents && (
          <p className="flex justify-between">
            <span>Pagas al llegar</span>
            <span>{formatCents(totalCents - depositCents)}</span>
          </p>
        )}
        <p className="mt-1.5 text-[15px] text-muted-foreground">{policy}</p>
      </div>
      <AcceptTerms when="Al reservar" />
      <ErrorText>{error}</ErrorText>
      <Action type="submit" disabled={pending}>
        {pending ? 'Apartando tu hora…' : `Pagar ${formatCents(depositCents)} y reservar`}
      </Action>
    </form>
  );
}
