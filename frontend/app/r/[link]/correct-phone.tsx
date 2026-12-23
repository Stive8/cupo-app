'use client';

import { useState, type FormEvent } from 'react';
import { PhoneField } from '@/components/booking/phone-field';
import { Action, ErrorText } from '@/components/kit';
import { useSubmit } from '@/components/panel/use-submit';
import { isPhone } from '@/lib/format';
import { correctPhone } from './actions';

export function CorrectPhone({
  link,
  phone,
  sendsWhatsApp,
}: {
  link: string;
  phone: string;
  sendsWhatsApp: boolean;
}) {
  const [value, setValue] = useState<string | null>(null);
  const { pending, error, setError, submit } = useSubmit();

  if (value === null) {
    return (
      <p>
        {sendsWhatsApp ? 'Te llega por WhatsApp al' : 'Reservaste con el'}{' '}
        <strong className="whitespace-nowrap">{phone}</strong>.{' '}
        <Action variant="link" onClick={() => setValue(phone)}>
          Corregir
        </Action>
      </p>
    );
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!isPhone(value!)) return setError('Escribe un celular de 10 dígitos que empiece por 3');
    submit(
      () => correctPhone(link, value!),
      () => {},
    );
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3" noValidate>
      <PhoneField value={value} onChange={setValue} />
      <ErrorText>{error}</ErrorText>
      <Action type="submit" variant="secondary" disabled={pending}>
        {pending ? 'Guardando…' : sendsWhatsApp ? 'Guardar y reenviar' : 'Guardar'}
      </Action>
    </form>
  );
}
