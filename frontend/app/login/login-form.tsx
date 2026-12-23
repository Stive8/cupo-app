'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Action, ErrorText, TextField } from '@/components/kit';
import { ForCustomers } from '@/components/nav/for-customers';
import { goAfterAuth, homeFor, safeRedirect } from '@/lib/safe-redirect';

export function LoginForm() {
  const searchParams = useSearchParams();
  const redirectTo = safeRedirect(searchParams.get('redirect'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(
    searchParams.has('expired') ? 'Tu sesión terminó. Inicia sesión de nuevo.' : '',
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');

    const formData = new FormData(event.currentTarget);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: formData.get('email'),
        password: formData.get('password'),
      }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);

    if (!res?.ok || !json?.success) {
      setLoading(false);
      setError(json?.message ?? 'No se pudo iniciar sesión. Intenta de nuevo');
      return;
    }

    goAfterAuth(redirectTo ?? homeFor(json.user.role));
  }

  return (
    <div className="w-full max-w-md">
      <h1 className="mb-6 font-heading text-3xl font-semibold tracking-tight">Entra a tu negocio</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4.5">
        <TextField label="Correo" name="email" type="email" autoComplete="email" required />
        <TextField
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Link href="/recuperar" className="self-start font-semibold underline">
          ¿Olvidaste tu contraseña?
        </Link>
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={loading}>
          {loading ? 'Entrando…' : 'Entrar'}
        </Action>
      </form>
      <p className="mt-4 text-muted-foreground">
        ¿No tienes cuenta?{' '}
        <Link
          href={redirectTo ? `/register?redirect=${encodeURIComponent(redirectTo)}` : '/register'}
          className="font-semibold text-foreground underline"
        >
          Regístrate
        </Link>
      </p>
      <ForCustomers />
    </div>
  );
}
