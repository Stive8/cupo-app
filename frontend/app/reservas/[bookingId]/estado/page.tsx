import Link from 'next/link';
import { requireRole } from '@/lib/server/session';
import { notFound } from 'next/navigation';
import { apiFetch } from '@/lib/server/api';
import { formatCents, formatDateTime, formatTime } from '@/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { BookingView } from '@/lib/types/api';

function statusTitle(booking: BookingView): string {
  if (booking.status === 'pending') return 'Esperando confirmación del pago...';
  if (booking.paymentStatus === 'refund_pending') {
    return 'Tu reserva fue cancelada. El negocio debe devolverte el anticipo.';
  }
  if (booking.paymentStatus === 'refunded') return 'Tu anticipo fue devuelto.';
  if (booking.cancellationReason === 'payment_rejected') {
    return 'El pago fue rechazado y la hora quedó libre.';
  }
  if (booking.cancellationReason === 'expired') {
    return 'La reserva venció porque no recibimos el pago a tiempo.';
  }
  return 'Esta reserva fue cancelada.';
}

export default async function BookingStatusPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await params;
  const session = await requireRole('customer');

  const bookings = await apiFetch<BookingView[]>('/bookings/me', { token: session.token });
  const booking = bookings.find((b) => b.id === bookingId);
  if (!booking) notFound();

  if (booking.status === 'confirmed' || booking.status === 'completed') {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="relative mx-auto mb-6 h-24 w-24">
          <span className="absolute inset-0 animate-[pulse-ring_1.6s_ease-out_infinite] rounded-full bg-primary opacity-20" />
          <div className="relative flex h-24 w-24 animate-[pop-in_.55s_cubic-bezier(.22,1,.36,1)_both] items-center justify-center rounded-full bg-primary shadow-lg">
            <svg width="46" height="46" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                stroke="#fff"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">¡Reserva confirmada!</h1>
        <p className="mx-auto mt-2.5 mb-7 max-w-sm text-[15px] leading-relaxed text-muted-foreground">
          Puedes gestionarla cuando quieras desde <b className="text-foreground">Mis reservas</b>.
        </p>
        <Card className="mb-6 text-left">
          <CardContent className="pt-6 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">
              {booking.serviceName} en {booking.businessName}
            </p>
            <p>
              {formatDateTime(booking.startTime)} a {formatTime(booking.endTime)}
            </p>
            <p>
              Pagaste {formatCents(booking.paidCents)}.
              {booking.balanceCents > 0 && ` Al llegar pagas ${formatCents(booking.balanceCents)}.`}
            </p>
          </CardContent>
        </Card>
        <div className="flex gap-3">
          <Button render={<Link href="/reservas">Ver mis reservas</Link>} nativeButton={false} className="flex-1" />
          <Button
            render={<Link href="/">Explorar más</Link>}
            nativeButton={false}
            variant="outline"
            className="flex-1"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      {booking.status === 'pending' && <meta httpEquiv="refresh" content="3" />}
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{statusTitle(booking)}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {booking.serviceName}, {formatDateTime(booking.startTime)}. Anticipo:{' '}
            {formatCents(booking.depositCents)}
          </p>
          {booking.status === 'cancelled' && (
            <p>
              <Link href={`/negocios/${booking.businessId}`} className="text-sm underline">
                Elegir otro horario
              </Link>
            </p>
          )}
          <Link href="/reservas" className="text-sm underline">
            Ver mis reservas
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
