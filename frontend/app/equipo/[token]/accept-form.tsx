'use client';

import { useState, type FormEvent } from 'react';
import { Action, ErrorText, TextField } from '@/components/kit';
import { AcceptTerms } from '@/components/nav/accept-terms';
import { goAfterAuth } from '@/lib/safe-redirect';

export function AcceptForm({ token }: { token: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const formData = new FormData(event.currentTarget);
    const res = await fetch(`/api/auth/invitacion/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: formData.get('email'), password: formData.get('password') }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (!res?.ok || !json?.success) {
      setLoading(false);
      setError(json?.message ?? 'No pudimos crear tu acceso. Intenta de nuevo');
      return;
    }
    goAfterAuth('/panel');
  }

  return (
    <form onSubmit={accept} className="flex flex-col gap-4.5">
      <TextField label="Correo" name="email" type="email" autoComplete="email" required />
      <TextField
        label="Contraseña"
        hint="mínimo 8 caracteres"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
      />
      <AcceptTerms when="Al entrar" />
      <ErrorText>{error}</ErrorText>
      <Action type="submit" disabled={loading}>
        {loading ? 'Entrando…' : 'Entrar a la agenda'}
      </Action>
    </form>
  );
}
