'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Action, ErrorText, Note, TextField } from '@/components/kit';
import { useSubmit } from '@/components/panel/use-submit';
import { goAfterAuth, homeFor } from '@/lib/safe-redirect';
import type { ActionResult } from '@/lib/server/action';
import type { UserRole } from '@/lib/types/api';
import { sendPasswordCode } from './actions';

async function resetPassword(
  email: string,
  code: string,
  password: string,
): Promise<ActionResult<UserRole>> {
  const res = await fetch('/api/auth/contrasena', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code, password }),
  });
  const json = await res.json();
  return res.ok ? { ok: true, data: json.user.role } : { ok: false, error: json.message };
}

/** Correo y luego código con la contraseña nueva. Al terminar ya queda adentro. */
export function RecoverForm() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState<{ testCode: string | null } | null>(null);
  const { pending, error, setError, submit } = useSubmit();

  function send(event?: FormEvent) {
    event?.preventDefault();
    submit(
      () => sendPasswordCode(email),
      (data) => {
        setCode('');
        setSent(data);
      },
    );
  }

  function change(event: FormEvent) {
    event.preventDefault();
    if (code.length < 6) return setError('El código tiene 6 dígitos');
    submit(
      () => resetPassword(email, code, password),
      (role) => goAfterAuth(homeFor(role)),
    );
  }

  if (!sent) {
    return (
      <form onSubmit={send} className="flex w-full max-w-md flex-col gap-4.5">
        <h1 className="titulo-1">
          ¿Olvidaste tu contraseña?
        </h1>
        <p>Escribe el correo con el que entras a Reservanza y te damos un código para cambiarla.</p>
        <TextField
          label="Correo"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={({ target }) => setEmail(target.value)}
        />
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Un momento…' : 'Pedir código'}
        </Action>
        <Link href="/login" className="font-semibold underline">
          Volver a entrar
        </Link>
      </form>
    );
  }

  return (
    <form onSubmit={change} className="flex w-full max-w-md flex-col gap-4.5">
      <h1 className="titulo-1">
        Crea tu contraseña nueva
      </h1>
      {sent.testCode ? (
        <Note>
          Modo de pruebas: no se envía ningún correo. Tu código es <strong>{sent.testCode}</strong>.
        </Note>
      ) : (
        <p>
          Si <strong className="break-words">{email}</strong> tiene una cuenta, te acabamos de
          enviar un código. Si no lo ves en un minuto, revisa el correo no deseado (spam).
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
      <TextField
        label="Contraseña nueva"
        hint="mínimo 8 caracteres"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        value={password}
        onChange={({ target }) => setPassword(target.value)}
      />
      <ErrorText>{error}</ErrorText>
      <Action type="submit" disabled={pending}>
        {pending ? 'Un momento…' : 'Cambiar y entrar'}
      </Action>
      <div className="flex flex-wrap gap-x-5">
        <Action variant="link" disabled={pending} onClick={() => send()}>
          Pedir otro código
        </Action>
        <Action
          variant="link"
          disabled={pending}
          onClick={() => {
            setError('');
            setSent(null);
          }}
        >
          Cambiar el correo
        </Action>
      </div>
    </form>
  );
}
