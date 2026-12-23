'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Action, ErrorText, Note, TextField } from '@/components/kit';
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
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ testCode: string | null } | null>(null);
  const expired = useSearchParams().has('expired');
  const { pending, error, setError, submit } = useSubmit();

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (!isPhone(phone)) return setError('Escribe un celular de 10 dígitos que empiece por 3');
    submit(
      () => sendCode(phone),
      (data) => {
        setCode('');
        setSent(data);
      },
    );
  }

  function verify(event: FormEvent) {
    event.preventDefault();
    if (code.length < 6) return setError('El código tiene 6 dígitos');
    submit(
      () => verifyCode(phone, code),
      () => goAfterAuth('/reservas'),
    );
  }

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
    <form onSubmit={verify} className="flex flex-col gap-5" noValidate>
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Escribe el código</h1>
      {sent.testCode ? (
        <Note>
          Modo de pruebas: no se envía WhatsApp. Tu código es <strong>{sent.testCode}</strong>.
        </Note>
      ) : (
        <p>
          Lo enviamos por WhatsApp al <strong className="whitespace-nowrap">{phone}</strong>.
        </p>
      )}
      <TextField
        label="Código de 6 dígitos"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={6}
        value={code}
        onChange={({ target }) => setCode(target.value.replace(/\D/g, ''))}
        className="text-2xl tracking-[.2em]"
      />
      <ErrorText>{error}</ErrorText>
      <Action type="submit" disabled={pending}>
        {pending ? 'Un momento…' : 'Entrar'}
      </Action>
      <div className="flex flex-wrap gap-x-5">
        <Action variant="link" disabled={pending} onClick={() => send()}>
          Enviar otro código
        </Action>
        <Action
          variant="link"
          disabled={pending}
          onClick={() => {
            setError('');
            setSent(null);
          }}
        >
          Cambiar el celular
        </Action>
      </div>
    </form>
  );
}
