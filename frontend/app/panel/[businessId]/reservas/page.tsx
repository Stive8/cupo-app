import { requireRole } from '@/lib/server/session';
import { getOwnedBusinessOrNotFound } from '@/lib/server/businesses';
import { apiFetch } from '@/lib/server/api';
import { formatCents, formatDateTime } from '@/lib/format';
import { FormError } from '@/components/form-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent } from '@/components/ui/card';
import type { BookingView } from '@/lib/types/api';
import { cancelBookingAction, markRefundedAction } from './actions';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendiente de pago',
  confirmed: 'Confirmada',
  cancelled: 'Cancelada',
  completed: 'Completada',
};

const REASON_LABEL: Record<string, string> = {
  customer: 'por el cliente',
  business: 'por el negocio',
  expired: 'venció sin pago',
  payment_rejected: 'pago rechazado',
};

function currentTimeMs(): number {
  return Date.now();
}

export default async function BusinessBookingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { businessId } = await params;
  const { error } = await searchParams;
  const session = await requireRole('business_owner');
  await getOwnedBusinessOrNotFound(session.token, businessId);
  const bookings = await apiFetch<BookingView[]>(`/bookings/business/${businessId}`, {
    token: session.token,
  });

  const now = currentTimeMs();
  const isActive = (b: BookingView) => b.status === 'pending' || b.status === 'confirmed';
  const sorted = [
    ...bookings.filter(isActive).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    ...bookings
      .filter((b) => !isActive(b))
      .sort((a, b) => b.startTime.localeCompare(a.startTime)),
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Reservas</h1>
      <FormError message={error} />
      <Card>
        <CardContent className="pt-6">
          {sorted.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no tienes reservas.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Depósito</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell>
                      <div className="font-medium">{formatDateTime(booking.startTime)}</div>
                      <div className="text-xs text-muted-foreground">{booking.serviceName}</div>
                    </TableCell>
                    <TableCell>
                      <div>{booking.customer?.fullName}</div>
                      <div className="text-xs text-muted-foreground">
                        {booking.customer?.phone ?? booking.customer?.email}
                      </div>
                      {booking.notes && (
                        <div className="max-w-48 text-xs whitespace-normal text-muted-foreground">
                          Nota: {booking.notes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={booking.status === 'confirmed' ? 'default' : 'secondary'}>
                        {STATUS_LABEL[booking.status]}
                      </Badge>
                      {booking.cancellationReason && (
                        <div className="mt-1 text-xs text-muted-foreground">
                          {REASON_LABEL[booking.cancellationReason]}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{formatCents(booking.depositCents)}</TableCell>
                    <TableCell>{formatCents(booking.totalCents)}</TableCell>
                    <TableCell>
                      {isActive(booking) && new Date(booking.startTime).getTime() > now && (
                        <form action={cancelBookingAction.bind(null, businessId, booking.id)}>
                          <Button type="submit" variant="ghost" size="sm">
                            Cancelar
                          </Button>
                        </form>
                      )}
                      {booking.paymentStatus === 'refund_pending' && (
                        <form action={markRefundedAction.bind(null, businessId, booking.id)}>
                          <Button type="submit" variant="outline" size="sm">
                            Marcar devuelto
                          </Button>
                        </form>
                      )}
                      {booking.paymentStatus === 'refunded' && (
                        <span className="text-xs text-muted-foreground">Devuelto</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
