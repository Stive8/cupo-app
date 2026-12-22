import Link from 'next/link';
import { requireRole } from '@/lib/server/session';
import { getOwnedBusinessOrNotFound } from '@/lib/server/businesses';
import { apiFetch } from '@/lib/server/api';
import { formatCents, formatDateTime } from '@/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { BusinessStats } from '@/lib/types/api';

export default async function BusinessDashboardPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const session = await requireRole('business_owner');
  const business = await getOwnedBusinessOrNotFound(session.token, businessId);

  const stats = await apiFetch<BusinessStats>(`/bookings/business/${businessId}/stats`, {
    token: session.token,
  });

  return (
    <div className="space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Dashboard</h1>

      {business.status !== 'active' && (
        <Card className="border-primary/40 bg-accent">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
            <span>Tu negocio todavía no está publicado.</span>
            <Link
              href={`/panel/${businessId}/ajustes`}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Publicar en Ajustes →
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">Confirmadas</CardTitle>
          </CardHeader>
          <CardContent className="font-heading text-3xl font-semibold">{stats.confirmed}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">Pendientes de pago</CardTitle>
          </CardHeader>
          <CardContent className="font-heading text-3xl font-semibold">{stats.pending}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">Completadas</CardTitle>
          </CardHeader>
          <CardContent className="font-heading text-3xl font-semibold">{stats.completed}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">Ingresos por depósitos</CardTitle>
          </CardHeader>
          <CardContent className="font-heading text-3xl font-semibold">
            {formatCents(stats.depositCents)}
          </CardContent>
        </Card>
      </div>

      {stats.refundPendingCents > 0 && (
        <Card className="border-primary/40 bg-accent">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
            <span>
              Tienes {formatCents(stats.refundPendingCents)} en depósitos por devolver de reservas
              canceladas.
            </span>
            <Link
              href={`/panel/${businessId}/reservas`}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Ver reservas →
            </Link>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Próximas reservas ({stats.today} para hoy)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {stats.upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tienes reservas confirmadas próximas.</p>
          ) : (
            stats.upcoming.map((booking) => (
              <div key={booking.id} className="flex items-center justify-between text-sm">
                <span>{formatDateTime(booking.startTime)}</span>
                <span className="text-muted-foreground">
                  {booking.customer?.fullName} · {booking.serviceName}
                </span>
              </div>
            ))
          )}
          <Link
            href={`/panel/${businessId}/horarios`}
            className="inline-block pt-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Ver agenda →
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
