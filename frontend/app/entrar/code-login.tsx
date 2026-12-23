'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Action, ErrorText, Note } from '@/components/kit';
import { CodeForm } from '@/components/booking/code-form';
import { EmailField } from '@/components/booking/email-field';
import { PhoneField } from '@/components/booking/phone-field';
import { AcceptTerms } from '@/components/nav/accept-terms';
import { useSubmit } from '@/components/panel/use-submit';
import type { ActionResult } from '@/lib/server/action';
import type { Channels } from '@/lib/channels';
import { EMAIL_PROBLEM, isEmail, isPhone, PHONE_PROBLEM } from '@/lib/format';
import { goAfterAuth } from '@/lib/safe-redirect';
import { sendCode } from './actions';

async function verifyCode(
  channel: Channels['codes'],
  to: string,
  code: string,
): Promise<ActionResult> {
  const byEmail = channel === 'email';
  const res = await fetch(byEmail ? '/api/auth/correo' : '/api/auth/celular', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ [byEmail ? 'email' : 'phone']: to, code }),
  });
  const json = await res.json();
  return res.ok ? { ok: true, data: null } : { ok: false, error: json.message };
}

/** Correo o celular, y luego código. La primera vez crea la cuenta sin preguntar nada más. */
export function CodeLogin({ channel }: { channel: Channels['codes'] }) {
  const byEmail = channel === 'email';
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState<{ key: number; testCode: string | null } | null>(null);
  const expired = useSearchParams().has('expired');
  const { pending, error, setError, submit } = useSubmit();

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (byEmail && !isEmail(contact)) return setError(EMAIL_PROBLEM);
    if (!byEmail && !isPhone(contact)) return setError(PHONE_PROBLEM);
    submit(
      () => sendCode(channel, contact),
      ({ testCode }) => setSent((last) => ({ key: (last?.key ?? 0) + 1, testCode })),
    );
  }

  const verify = (code: string) =>
    submit(
      () => verifyCode(channel, contact, code),
      () => goAfterAuth('/reservas'),
    );

  if (!sent) {
    return (
      <form onSubmit={send} className="flex flex-col gap-5" noValidate>
        <h1 className="letrero-1">{byEmail ? 'Entra con tu correo' : 'Entra con tu celular'}</h1>
        {expired && <Note>Tu sesión terminó. Entra otra vez.</Note>}
        <p>
          Usa el mismo {byEmail ? 'correo' : 'número'} con el que reservas. Te enviamos un código, sin
          contraseñas.
        </p>
        {byEmail ? (
          <EmailField value={contact} onChange={setContact} />
        ) : (
          <PhoneField value={contact} onChange={setContact} />
        )}
        <AcceptTerms when="Al pedir el código" />
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Enviando…' : byEmail ? 'Enviar código al correo' : 'Enviar código por WhatsApp'}
        </Action>
      </form>
    );
  }

  return (
    <CodeForm
      // Un código nuevo empieza con la casilla vacía.
      key={sent.key}
      title="Escribe el código"
      channel={channel}
      to={contact.trim()}
      testCode={sent.testCode}
      action="Entrar"
      pending={pending}
      error={error}
      onSubmit={verify}
      onResend={() => send()}
      onChangeContact={() => {
        setError('');
        setSent(null);
      }}
    />
  );
}
