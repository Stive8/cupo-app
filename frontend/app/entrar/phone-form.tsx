'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Action, ErrorText, Note } from '@/components/kit';
import { CodeForm } from '@/components/booking/code-form';
import { PhoneField } from '@/components/booking/phone-field';
import { AcceptTerms } from '@/components/nav/accept-terms';
import { useSubmit } from '@/components/panel/use-submit';
import type { ActionResult } from '@/lib/server/action';
import { isPhone } from '@/lib/format';
import { goAfterAuth } from '@/lib/safe-redirect';
import { sendCode } from './actions';

async function verifyCode(phone: string, code: string): Promise<ActionResult> {
  const res = await fetch('/api/auth/celular', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, code }),
  });
  const json = await res.json();
  return res.ok ? { ok: true, data: null } : { ok: false, error: json.message };
}

/** Celular y luego código. La primera vez crea la cuenta sin preguntar nada más. */
export function PhoneForm() {
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<{ key: number; testCode: string | null } | null>(null);
  const expired = useSearchParams().has('expired');
  const { pending, error, setError, submit } = useSubmit();

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (!isPhone(phone)) return setError('Escribe un celular de 10 dígitos que empiece por 3');
    submit(
      () => sendCode(phone),
      ({ testCode }) => setSent((last) => ({ key: (last?.key ?? 0) + 1, testCode })),
    );
  }

  const verify = (code: string) =>
    submit(
      () => verifyCode(phone, code),
      () => goAfterAuth('/reservas'),
    );

  if (!sent) {
    return (
      <form onSubmit={send} className="flex flex-col gap-5" noValidate>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Entra con tu celular</h1>
        {expired && <Note>Tu sesión terminó. Entra otra vez con tu celular.</Note>}
        <p>Usa el mismo número con el que reservas. Te enviamos un código, sin contraseñas.</p>
        <PhoneField value={phone} onChange={setPhone} />
        <AcceptTerms when="Al pedir el código" />
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Enviando…' : 'Enviar código por WhatsApp'}
        </Action>
      </form>
    );
  }

  return (
    <CodeForm
      // Un código nuevo empieza con la casilla vacía.
      key={sent.key}
      title="Escribe el código"
      phone={phone}
      testCode={sent.testCode}
      action="Entrar"
      pending={pending}
      error={error}
      onSubmit={verify}
      onResend={() => send()}
      onChangePhone={() => {
        setError('');
        setSent(null);
      }}
    />
  );
}
