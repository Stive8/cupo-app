import { requireRole } from '@/lib/server/session';
import { getOwnedBusinessOrNotFound } from '@/lib/server/businesses';
import { apiFetch } from '@/lib/server/api';
import { dayKey, formatDayHeading, formatTime, groupByDay } from '@/lib/format';
import { FormError } from '@/components/form-error';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AvailabilitySlot, BookingView, Service } from '@/lib/types/api';
import {
  blockSlotAction,
  createSlotAction,
  createSlotsBulkAction,
  deleteSlotAction,
  unblockSlotAction,
} from './actions';
import { Field, ServiceSelect } from './slot-form-fields';

const STATUS_LABEL: Record<string, string> = {
  available: 'Disponible',
  booked: 'Reservado',
  blocked: 'Bloqueado',
};

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'outline'> = {
  available: 'default',
  booked: 'secondary',
  blocked: 'outline',
};

const WEEKDAYS = [
  [1, 'Lun'],
  [2, 'Mar'],
  [3, 'Mié'],
  [4, 'Jue'],
  [5, 'Vie'],
  [6, 'Sáb'],
  [0, 'Dom'],
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

function currentTimeMs(): number {
  return Date.now();
}

export default async function SlotsPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ error?: string; created?: string; skipped?: string }>;
}) {
  const { businessId } = await params;
  const { error, created, skipped } = await searchParams;
  const session = await requireRole('business_owner');
  await getOwnedBusinessOrNotFound(session.token, businessId);

  const [slots, services, bookings] = await Promise.all([
    apiFetch<AvailabilitySlot[]>(`/slots/business/${businessId}/manage`, { token: session.token }),
    apiFetch<Service[]>(`/services/business/${businessId}`),
    apiFetch<BookingView[]>(`/bookings/business/${businessId}`, { token: session.token }),
  ]);

  const boundCreate = createSlotAction.bind(null, businessId);

  const boundBulk = createSlotsBulkAction.bind(null, businessId);

  const now = currentTimeMs();
  const groups = groupByDay(slots.filter((slot) => new Date(slot.endTime).getTime() > now));
  const servicesById = new Map(services.map((service) => [service.id, service]));
  const activeBySlot = new Map<string, BookingView[]>();
  for (const booking of bookings) {
    if (booking.status !== 'pending' && booking.status !== 'confirmed') continue;
    activeBySlot.set(booking.slotId, [...(activeBySlot.get(booking.slotId) ?? []), booking]);
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Agenda</h1>
      <FormError message={error} />
      {created !== undefined && (
        <p className="rounded-md border border-primary/40 bg-accent px-3 py-2 text-sm">
          Se crearon {Number(created)} horarios.
          {Number(skipped) > 0 && ` Se omitieron ${Number(skipped)} que ya existían o ya pasaron.`}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Próximos horarios</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tienes horarios próximos.</p>
          ) : (
            groups.map(([day, daySlots]) => (
              <div key={day} className="space-y-2">
                <h3 className="font-heading text-sm font-semibold capitalize text-foreground">
                  {formatDayHeading(daySlots[0].startTime)}
                </h3>
                <div className="space-y-2">
                  {daySlots.map((slot) => {
                    const boundBlock = blockSlotAction.bind(null, businessId, slot.id);
                    const boundUnblock = unblockSlotAction.bind(null, businessId, slot.id);
                    const boundDelete = deleteSlotAction.bind(null, businessId, slot.id);
                    return (
                      <div
                        key={slot.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium">
                            {formatTime(slot.startTime)} – {formatTime(slot.endTime)}
                          </span>
                          <Badge variant={STATUS_VARIANT[slot.status]}>
                            {STATUS_LABEL[slot.status]}
                          </Badge>
                          <span className="text-sm text-muted-foreground">
                            {servicesById.get(slot.serviceId)?.name}
                            {activeBySlot
                              .get(slot.id)
                              ?.map(
                                (b) =>
                                  ` · ${b.customer?.fullName}${b.status === 'pending' ? ' (sin pagar)' : ''}`,
                              )}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          {slot.status === 'available' && slot.bookedCount === 0 && (
                            <>
                              <form action={boundBlock}>
                                <Button type="submit" variant="outline" size="sm">
                                  Bloquear
                                </Button>
                              </form>
                              <form action={boundDelete}>
                                <Button type="submit" variant="ghost" size="sm">
                                  Eliminar
                                </Button>
                              </form>
                            </>
                          )}
                          {slot.status === 'blocked' && (
                            <form action={boundUnblock}>
                              <Button type="submit" variant="outline" size="sm">
                                Desbloquear
                              </Button>
                            </form>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {services.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Crear horarios repetidos</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={boundBulk} className="space-y-4">
              <ServiceSelect id="bulkServiceId" services={services} />
              <div className="grid grid-cols-2 gap-4">
                <Field id="fromDate" label="Desde" type="date" defaultValue={dayKey(new Date(now))} />
                <Field
                  id="toDate"
                  label="Hasta"
                  type="date"
                  defaultValue={dayKey(new Date(now + 13 * DAY_MS))}
                />
                <Field id="openTime" label="Abre" type="time" defaultValue="08:00" />
                <Field id="closeTime" label="Cierra" type="time" defaultValue="22:00" />
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Días</legend>
                <div className="flex flex-wrap gap-3">
                  {WEEKDAYS.map(([value, label]) => (
                    <label key={value} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" name="weekdays" value={value} defaultChecked />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="submit">Crear horarios</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Crear un horario</CardTitle>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Crea primero un servicio para poder agregar horarios.
            </p>
          ) : (
            <form action={boundCreate} className="space-y-4">
              <ServiceSelect id="serviceId" services={services} />
              <Field id="startTime" label="Inicio" type="datetime-local" />
              <p className="text-xs text-muted-foreground">
                La hora de fin se calcula con la duración del servicio.
              </p>
              <Button type="submit">Crear horario</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
