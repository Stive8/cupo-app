import Link from 'next/link';
import { actionClass } from '@/components/kit';

export default function BookingNotFound() {
  return (
    <div className="flex flex-col items-start gap-4 py-7">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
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
