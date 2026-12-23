import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { homeFor } from '@/lib/safe-redirect';
import { getSession } from '@/lib/server/session';
import { LoginForm } from './login-form';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  // Ya entró: no le pide la contraseña otra vez, salvo que el servidor haya cerrado su sesión.
  const session = await getSession();
  if (session && session.role !== 'customer' && !(await searchParams).expired) {
    redirect(homeFor(session.role));
  }

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
