'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Action, ErrorText, TextField } from '@/components/kit';
import { AcceptTerms } from '@/components/nav/accept-terms';
import { ForCustomers } from '@/components/nav/for-customers';
import { goAfterAuth, homeFor, safeRedirect } from '@/lib/safe-redirect';

/** Solo se registran los negocios: quien reserva usa su nombre y su celular. */
export function RegisterForm() {
  const searchParams = useSearchParams();
  const redirectTo = safeRedirect(searchParams.get('redirect'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');

    const formData = new FormData(event.currentTarget);
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: formData.get('email'),
        password: formData.get('password'),
        fullName: formData.get('fullName'),
        phone: formData.get('phone') || undefined,
        role: 'business_owner',
      }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);

    if (!res?.ok || !json?.success) {
      setLoading(false);
      setError(json?.message ?? 'No se pudo crear la cuenta. Intenta de nuevo');
      return;
    }

    goAfterAuth(redirectTo ?? homeFor('business_owner'));
  }

  return (
    <div className="w-full max-w-md">
      <h1 className="mb-6 font-heading text-3xl font-semibold tracking-tight">Crea la cuenta de tu negocio</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4.5">
        <TextField label="Nombre completo" name="fullName" autoComplete="name" required />
        <TextField label="Correo" name="email" type="email" autoComplete="email" required />
        <TextField
          label="Celular"
          hint="para avisarte por WhatsApp"
          name="phone"
          type="tel"
          autoComplete="tel"
        />
        <TextField
          label="Contraseña"
          hint="mínimo 8 caracteres"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
        <AcceptTerms when="Al crear la cuenta" />
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={loading}>
          {loading ? 'Creando cuenta…' : 'Crear cuenta'}
        </Action>
      </form>
      <p className="mt-4 text-muted-foreground">
        ¿Ya tienes cuenta?{' '}
        <Link
          href={redirectTo ? `/login?redirect=${encodeURIComponent(redirectTo)}` : '/login'}
          className="font-semibold text-foreground underline"
        >
          Inicia sesión
        </Link>
      </p>
      <ForCustomers />
    </div>
  );
}
