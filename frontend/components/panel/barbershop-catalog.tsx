'use client';

import { useState, type FormEvent } from 'react';
import {
  createCourt,
  createStaff,
  removeCourt,
  removeStaff,
  updateCourt,
  updateStaff,
} from '@/app/panel/actions';
import { Action, Chip, ErrorText, SectionTitle, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { StaffAvatar } from '@/components/staff-avatar';
import { StaffFields } from '@/components/staff-fields';
import { DurationSelect } from '@/components/wizard/barbershop-steps';
import { MIN_PRICE, MIN_PRICE_MESSAGE } from '@/components/wizard/draft';
import { PriceField, SummaryRow } from '@/components/wizard/steps';
import { formatCents, formatDuration } from '@/lib/format';
import { describeStaff, joinNames } from '@/lib/staff-text';
import { BARBER_SERVICES, doesService } from '@/lib/verticals';
import type { Service, StaffMember } from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

type OpenSheet =
  | { type: 'service'; service: Service | null }
  | { type: 'staff'; member: StaffMember | null };

/** Lo que ofrece una barbería: sus servicios y quiénes los hacen. */
export function BarbershopCatalog({
  businessId,
  services,
  staff,
}: {
  businessId: string;
  services: Service[];
  staff: StaffMember[];
}) {
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const close = () => setSheet(null);

  function whoDoes({ id }: Service): string {
    const able = staff.filter((member) => doesService(member, id));
    if (able.length === 0) return 'Nadie lo hace: no se puede reservar';
    if (able.length === staff.length && staff.length > 1) return 'Lo hacen todos';
    return joinNames(able.map(({ name }) => name));
  }

  return (
    <>
      <section>
        <SectionTitle>Servicios</SectionTitle>
        <div className="max-w-[680px]">
          {services.length === 0 && (
            <p className="pt-3 text-muted-foreground">
              Agrega tu primer servicio para empezar a recibir reservas.
            </p>
          )}
          {services.map((service) => (
            <SummaryRow
              key={service.id}
              title={`${service.name}, ${formatCents(service.priceCents)}`}
              value={`${formatDuration(service.durationMinutes)}. ${whoDoes(service)}`}
            >
              <Action
                variant="link"
                aria-label={`Cambiar ${service.name}`}
                onClick={() => setSheet({ type: 'service', service })}
              >
                Cambiar
              </Action>
            </SummaryRow>
          ))}
          <Action
            variant="secondary"
            className="mt-4"
            onClick={() => setSheet({ type: 'service', service: null })}
          >
            Agregar servicio
          </Action>
        </div>
      </section>

      <section className="mt-3">
        <SectionTitle>Barberos</SectionTitle>
        <div className="max-w-[680px]">
          {staff.length === 0 && (
            <p className="pt-3 text-muted-foreground">
              Agrega a quien atiende para empezar a recibir reservas.
            </p>
          )}
          {staff.map((member, position) => (
            <div key={member.id} className="flex items-center gap-3 border-b">
              <StaffAvatar name={member.name} position={position} />
              <div className="min-w-0 flex-1 [&>div]:border-b-0">
                <SummaryRow
                  title={member.name}
                  value={describeStaff({
                    skills: services
                      .filter(({ id }) => doesService(member, id))
                      .map(({ name }) => name),
                    doesAll: services.every(({ id }) => doesService(member, id)),
                    daysOff: member.daysOff,
                  })}
                >
                  <Action
                    variant="link"
                    aria-label={`Cambiar a ${member.name}`}
                    onClick={() => setSheet({ type: 'staff', member })}
                  >
                    Cambiar
                  </Action>
                </SummaryRow>
              </div>
            </div>
          ))}
          <Action
            variant="secondary"
            className="mt-4"
            onClick={() => setSheet({ type: 'staff', member: null })}
          >
            Agregar barbero
          </Action>
        </div>
      </section>

      {sheet?.type === 'service' && (
        <ServiceSheet
          businessId={businessId}
          services={services}
          service={sheet.service}
          onClose={close}
        />
      )}
      {sheet?.type === 'staff' && (
        <StaffSheet
          businessId={businessId}
          services={services}
          member={sheet.member}
          onClose={close}
        />
      )}
    </>
  );
}

function ServiceSheet({
  businessId,
  services,
  service,
  onClose,
}: {
  businessId: string;
  services: Service[];
  service: Service | null;
  onClose: () => void;
}) {
  const { pending, error, setError, submit } = useSubmit();
  const [kind, setKind] = useState(service?.kind ?? null);
  const [name, setName] = useState(service?.name ?? '');
  const [duration, setDuration] = useState(service?.durationMinutes ?? 30);
  const [price, setPrice] = useState((service?.priceCents ?? 0) / 100);
  const [removing, setRemoving] = useState(false);
  const common = service
    ? []
    : BARBER_SERVICES.filter((each) => !services.some((other) => other.kind === each.kind));

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre.');
    if (price < MIN_PRICE) return setError(MIN_PRICE_MESSAGE);
    const input = { name, durationMinutes: duration, priceCents: price * 100 };
    submit(
      () =>
        service
          ? updateCourt(service.id, input)
          : createCourt(businessId, {
              ...input,
              kind,
              nightPriceCents: null,
              weekendPriceCents: null,
              weekendNightPriceCents: null,
            }),
      () => {
        onClose();
        notify(service ? 'Cambios guardados' : 'Servicio agregado');
      },
    );
  }

  if (service && removing) {
    return (
      <RemoveSheet
        name={service.name}
        text="Nadie más lo podrá reservar. No se puede deshacer."
        done="Servicio quitado"
        onRemove={() => removeCourt(service.id)}
        onClose={onClose}
        onBack={() => setRemoving(false)}
      />
    );
  }

  return (
    <Sheet title={service ? `Editar ${service.name}` : 'Agregar servicio'} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4.5">
        {common.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {common.map((each) => (
              <Chip
                key={each.kind}
                selected={each.kind === kind}
                onClick={() => {
                  setKind(each.kind);
                  setName(each.name);
                  setDuration(each.durationMinutes);
                  setError('');
                }}
              >
                {each.name}
              </Chip>
            ))}
          </div>
        )}
        <TextField
          label="Nombre"
          value={name}
          onChange={({ target }) => {
            // Con otro nombre ya es un servicio propio, no el de la lista.
            if (!service) setKind(null);
            setName(target.value);
            setError('');
          }}
          autoComplete="off"
          maxLength={120}
        />
        <div className="grid grid-cols-2 gap-3">
          <DurationSelect value={duration} onChange={setDuration} />
          <PriceField
            label="Precio"
            value={price}
            onChange={(pesos) => {
              setPrice(pesos);
              setError('');
            }}
          />
        </div>
        {service && (
          <p className="text-[15px] text-muted-foreground">
            Las citas ya hechas conservan su hora y su precio.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Guardando…' : service ? 'Guardar cambios' : 'Agregar servicio'}
        </Action>
        {service && (
          <Action variant="link" className="text-destructive" onClick={() => setRemoving(true)}>
            Quitar servicio
          </Action>
        )}
      </form>
    </Sheet>
  );
}

export function StaffSheet({
  businessId,
  services,
  member,
  onClose,
}: {
  businessId: string;
  services: Service[];
  member: StaffMember | null;
  onClose: () => void;
}) {
  const { pending, error, setError, submit } = useSubmit();
  const [name, setName] = useState(member?.name ?? '');
  const [skills, setSkills] = useState(() =>
    services.filter(({ id }) => !member || doesService(member, id)).map(({ id }) => id),
  );
  const [daysOff, setDaysOff] = useState(member?.daysOff ?? []);
  const [removing, setRemoving] = useState(false);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre.');
    if (services.length > 0 && skills.length === 0) {
      return setError('Elige al menos un servicio.');
    }
    // Quien hace todo también hace lo que se agregue después.
    const serviceIds = skills.length === services.length ? null : skills;
    const input = { name, daysOff, serviceIds };
    submit(
      () => (member ? updateStaff(member.id, input) : createStaff(businessId, input)),
      () => {
        onClose();
        notify(member ? 'Cambios guardados' : `Ya pueden reservar con ${name.trim()}`);
      },
    );
  }

  if (member && removing) {
    return (
      <RemoveSheet
        name={`a ${member.name}`}
        text="Deja de salir en tu agenda y nadie más podrá reservar con esa persona. Si tiene citas pendientes, primero pásalas a otro barbero o cancélalas."
        done="Barbero quitado"
        onRemove={() => removeStaff(member.id)}
        onClose={onClose}
        onBack={() => setRemoving(false)}
      />
    );
  }

  return (
    <Sheet
      title={member ? `Editar a ${member.name}` : 'Agregar barbero'}
      description="Tiene su propia agenda, con el horario de tu negocio"
      onClose={onClose}
    >
      <form onSubmit={save} className="flex flex-col gap-4.5">
        <TextField
          label="Nombre"
          value={name}
          onChange={({ target }) => {
            setName(target.value);
            setError('');
          }}
          autoComplete="off"
          maxLength={60}
        />
        <StaffFields
          services={services}
          skills={skills}
          daysOff={daysOff}
          onSkills={(ids) => {
            setSkills(ids);
            setError('');
          }}
          onDaysOff={setDaysOff}
        />
        {member && (
          <p className="text-[15px] text-muted-foreground">
            Las citas que ya tiene siguen en pie, aunque caigan en un día de descanso.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Guardando…' : member ? 'Guardar cambios' : 'Agregar barbero'}
        </Action>
        {member && (
          <Action variant="link" className="text-destructive" onClick={() => setRemoving(true)}>
            Quitar barbero
          </Action>
        )}
      </form>
    </Sheet>
  );
}

function RemoveSheet({
  name,
  text,
  done,
  onRemove,
  onClose,
  onBack,
}: {
  name: string;
  text: string;
  done: string;
  onRemove: () => ReturnType<typeof removeStaff>;
  onClose: () => void;
  onBack: () => void;
}) {
  const { pending, error, submit } = useSubmit();
  return (
    <Sheet title={`Quitar ${name}`} onClose={onClose}>
      <p>{text}</p>
      <ErrorText>{error}</ErrorText>
      <Action
        variant="danger"
        disabled={pending}
        onClick={() =>
          submit(onRemove, () => {
            onClose();
            notify(done);
          })
        }
      >
        Quitar
      </Action>
      <Action variant="secondary" disabled={pending} onClick={onBack}>
        Conservar
      </Action>
    </Sheet>
  );
}
