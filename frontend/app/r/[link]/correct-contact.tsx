'use client';

import { useState, type FormEvent } from 'react';
import { EmailField } from '@/components/booking/email-field';
import { PhoneField } from '@/components/booking/phone-field';
import { Action, ErrorText } from '@/components/kit';
import { useSubmit } from '@/components/panel/use-submit';
import { EMAIL_PROBLEM, isEmail, isPhone, PHONE_PROBLEM } from '@/lib/format';
import { correctEmail, correctPhone } from './actions';

const KINDS = {
  phone: { Field: PhoneField, isValid: isPhone, problem: PHONE_PROBLEM, save: correctPhone },
  email: { Field: EmailField, isValid: isEmail, problem: EMAIL_PROBLEM, save: correctEmail },
};

/** El celular o el correo con el que reservó, por si lo escribió mal. */
export function CorrectContact({
  link,
  kind,
  value: current,
  label,
  resends,
}: {
  link: string;
  kind: keyof typeof KINDS;
  value: string;
  /** Lo que va antes del dato: "Reservaste con el". */
  label: string;
  /** Al guardarlo le vuelve a llegar la confirmación. */
  resends: boolean;
}) {
  const [value, setValue] = useState<string | null>(null);
  const { pending, error, setError, submit } = useSubmit();
  const { Field, isValid, problem, save } = KINDS[kind];

  if (value === null) {
    return (
      <p>
        {label} <strong className="break-words">{current}</strong>.{' '}
        <Action variant="link" onClick={() => setValue(current)}>
          Corregir
        </Action>
      </p>
    );
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (!isValid(value!)) return setError(problem);
    submit(
      () => save(link, value!),
      () => {},
    );
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-3" noValidate>
      <Field value={value} onChange={setValue} />
      <ErrorText>{error}</ErrorText>
      <Action type="submit" variant="secondary" disabled={pending}>
        {pending ? 'Guardando…' : resends ? 'Guardar y reenviar' : 'Guardar'}
      </Action>
    </form>
  );
}
