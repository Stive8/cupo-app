import Link from 'next/link';
import { actionClass } from '@/components/kit';

export default function BookingNotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-5 py-10">
      <h1 className="titulo-1">
        No encontramos esta reserva
      </h1>
      <p>
        Revisa que el enlace esté completo. Si corregiste tu celular, usa el enlace que te llegó al
        número nuevo.
      </p>
      <Link href="/reservas" className={actionClass('primary')}>
        Buscar con mi celular
      </Link>
    </div>
  );
}
