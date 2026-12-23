'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Action, ErrorText, Option, TextField } from '@/components/kit';
import { goAfterAuth, homeFor, safeRedirect } from '@/lib/safe-redirect';

const ROLES = [
  ['customer', 'Quiero reservar', 'Busco una cancha para jugar'],
  ['business_owner', 'Tengo canchas', 'Quiero recibir reservas'],
] as const;

export function RegisterForm() {
  const searchParams = useSearchParams();
  const redirectTo = safeRedirect(searchParams.get('redirect'));
  const [role, setRole] = useState<'customer' | 'business_owner'>(
    searchParams.get('tipo') === 'negocio' ? 'business_owner' : 'customer',
  );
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
        role,
      }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);

    if (!res?.ok || !json?.success) {
      setLoading(false);
      setError(json?.message ?? 'No se pudo crear la cuenta. Intenta de nuevo');
      return;
    }

    goAfterAuth(role === 'customer' && redirectTo ? redirectTo : homeFor(role));
  }

  return (
    <div className="w-full max-w-md">
      <h1 className="mb-6 font-heading text-3xl font-semibold tracking-tight">Crea tu cuenta</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4.5">
        <div className="grid grid-cols-2 gap-3">
          {ROLES.map(([id, title, text]) => (
            <Option key={id} selected={role === id} onClick={() => setRole(id)}>
              <span className="block font-bold">{title}</span>
              <span className="block text-[15px] text-muted-foreground">{text}</span>
            </Option>
          ))}
        </div>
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
    </div>
  );
}
