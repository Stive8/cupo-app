'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { Action, ErrorText, Note, TextField } from '@/components/kit';

/** Escribir el código que se envió al celular. */
export function CodeForm({
  title,
  phone,
  testCode,
  children,
  action,
  pending,
  error,
  onSubmit,
  onResend,
  onChangePhone,
}: {
  title: string;
  phone: string;
  /** Solo en modo de pruebas, cuando no hay WhatsApp. */
  testCode: string | null;
  /** Por qué se pide, si hace falta decirlo. */
  children?: ReactNode;
  /** Lo que dice el botón. */
  action: string;
  pending: boolean;
  error: string;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onChangePhone: () => void;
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
      <h1 className="font-heading text-3xl font-semibold tracking-tight">{title}</h1>
      {testCode ? (
        <Note>
          Modo de pruebas: no se envía WhatsApp. Tu código es <strong>{testCode}</strong>.
        </Note>
      ) : (
        <p>
          Lo enviamos por WhatsApp al <strong className="whitespace-nowrap">{phone}</strong>.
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
        <Action variant="link" disabled={pending} onClick={onChangePhone}>
          Cambiar el celular
        </Action>
      </div>
    </form>
  );
}
