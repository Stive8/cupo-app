'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import type { Channels } from '@/lib/channels';
import { Action, ErrorText, Note, TextField } from '@/components/kit';

/** Escribir el código que se envió al correo o al celular. */
export function CodeForm({
  title,
  channel,
  to,
  testCode,
  children,
  action,
  pending,
  error,
  onSubmit,
  onResend,
  onChangeContact,
}: {
  title: string;
  channel: Channels['codes'];
  /** El correo o el celular. */
  to: string;
  /** Solo en modo de pruebas, cuando el código no tiene por dónde salir. */
  testCode: string | null;
  /** Por qué se pide, si hace falta decirlo. */
  children?: ReactNode;
  /** Lo que dice el botón. */
  action: string;
  pending: boolean;
  error: string;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onChangeContact: () => void;
}) {
  const [code, setCode] = useState('');
  const [tooShort, setTooShort] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const incomplete = code.length < 6;
    setTooShort(incomplete);
    if (!incomplete) onSubmit(code);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <h1 className="letrero-1">{title}</h1>
      {testCode ? (
        <Note>
          Modo de pruebas: el código no se envió. Es <strong>{testCode}</strong>.
        </Note>
      ) : channel === 'email' ? (
        <p>
          Enviamos el código a <strong className="break-words">{to}</strong>. Si no lo ves en un minuto, mira
          en correo no deseado o spam.
        </p>
      ) : (
        <p>
          Lo enviamos por WhatsApp al <strong className="whitespace-nowrap">{to}</strong>.
        </p>
      )}
      {children}
      <TextField
        label="Código de 6 dígitos"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={6}
        value={code}
        onChange={({ target }) => {
          setCode(target.value.replace(/\D/g, ''));
          setTooShort(false);
        }}
        className="text-2xl tracking-[.2em]"
      />
      <ErrorText>{tooShort ? 'El código tiene 6 dígitos' : error}</ErrorText>
      <Action type="submit" disabled={pending}>
        {pending ? 'Un momento…' : action}
      </Action>
      <div className="flex flex-wrap gap-x-5">
        <Action variant="link" disabled={pending} onClick={onResend}>
          Enviar otro código
        </Action>
        <Action variant="link" disabled={pending} onClick={onChangeContact}>
          {channel === 'email' ? 'Cambiar el correo' : 'Cambiar el celular'}
        </Action>
      </div>
    </form>
  );
}
