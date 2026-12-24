import type { Metadata } from 'next';
import { RecoverForm } from './recover-form';

export const metadata: Metadata = { title: 'Cambia tu contraseña | Reservanza' };

export default function RecoverPage() {
  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-10">
      <RecoverForm />
    </div>
  );
}
