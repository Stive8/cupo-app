import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { homeFor } from '@/lib/safe-redirect';
import { getSession } from '@/lib/server/session';
import { RegisterForm } from './register-form';

export default async function RegisterPage() {
  const session = await getSession();
  if (session && session.role !== 'customer') redirect(homeFor(session.role));

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-8">
      <Suspense>
        <RegisterForm />
      </Suspense>
    </div>
  );
}
