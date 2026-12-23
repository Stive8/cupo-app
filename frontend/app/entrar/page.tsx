import type { Metadata } from 'next';
import { PhoneForm } from './phone-form';

export const metadata: Metadata = { title: 'Entra con tu celular | Cupo' };

export default function PhoneLoginPage() {
  return (
    <div className="mx-auto max-w-md px-5 py-10">
      <PhoneForm />
    </div>
  );
}
