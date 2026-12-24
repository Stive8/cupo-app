import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PhoneForm } from './phone-form';

export const metadata: Metadata = { title: 'Entra con tu celular | Reservanza' };

export default function PhoneLoginPage() {
  return (
    <div className="mx-auto max-w-md px-5 py-10">
      <Suspense>
        <PhoneForm />
      </Suspense>
    </div>
  );
}
