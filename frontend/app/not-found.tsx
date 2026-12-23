import type { Metadata } from 'next';
import Link from 'next/link';
import { actionClass } from '@/components/kit';

export const metadata: Metadata = { title: 'Página no encontrada | Cupo' };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-5 py-10">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
        No encontramos esta página
      </h1>
      <p>Puede que el enlace esté incompleto o que el negocio ya no esté publicado.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={actionClass('primary')}>
          Buscar canchas
        </Link>
        <Link href="/entrar" className={actionClass('secondary')}>
          Ver mis reservas
        </Link>
      </div>
    </div>
  );
}
