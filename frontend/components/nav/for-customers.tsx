import Link from 'next/link';

/** En las pantallas de negocios, para quien llegó buscando su reserva. */
export function ForCustomers() {
  return (
    <p className="mt-2 text-muted-foreground">
      ¿Vienes a reservar? No necesitas cuenta.{' '}
      <Link href="/entrar" className="font-semibold text-foreground underline">
        Ver mis reservas
      </Link>
    </p>
  );
}
