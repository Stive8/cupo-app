'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CourtImage, photoUrl } from '@/components/court-image';
import { Action, actionClass, SectionTitle } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { LogoutButton } from '@/components/nav/logout-button';
import { draftFrom } from '@/components/wizard/draft';
import type { EditableStep } from '@/components/wizard/editable';
import { SummaryRow } from '@/components/wizard/steps';
import { describeDeposit, summarizeHours, summarizePrices } from '@/components/wizard/summary';
import { courtKind } from '@/lib/courts';
import { formatCents, formatDate, formatDuration, formatPhone } from '@/lib/format';
import type { ManagedBusiness, Service, StaffMember, TeamMember } from '@/lib/types/api';
import { hasStaff, sortServices } from '@/lib/verticals';
import { BarbershopCatalog } from './barbershop-catalog';
import { CourtSheet } from './court-sheet';
import { ShareBusiness } from './share-business';
import { Team } from './team';

export function MyBusiness({
  business,
  courts,
  staff,
  team,
}: {
  business: ManagedBusiness;
  /** Canchas, o servicios de la barbería. */
  courts: Service[];
  /** Quienes atienden; vacío en canchas. */
  staff: StaffMember[];
  /** Null para el encargado: solo el dueño decide quién entra. */
  team: TeamMember[] | null;
}) {
  const [sheet, setSheet] = useState<{ court: Service | null } | null>(null);
  const isBarbershop = hasStaff(business);
  const draft = draftFrom(business, courts, []);
  const rows: [string, string, EditableStep][] = [
    [
      'Nombre y celular',
      `${business.name}, ${business.phone ? formatPhone(business.phone) : 'sin celular para tus clientes'}`,
      'nombre',
    ],
    ['Ubicación', `${business.address}, ${business.city}`, 'lugar'],
    ['Horario', summarizeHours(business), 'horario'],
    ['Precio', summarizePrices(draft), 'precio'],
    ['Anticipo', describeDeposit(business.depositPercentage, business.hasDirectPayment), 'anticipo'],
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titulo-1">
          Mi negocio
        </h1>
        <div className="flex flex-wrap items-center gap-4">
          {business.status === 'active' && (
            <Link href={`/negocios/${business.id}`} className={actionClass('link')}>
              Ver mi página
            </Link>
          )}
          {!isBarbershop && (
            <Action onClick={() => setSheet({ court: null })}>Agregar cancha</Action>
          )}
        </div>
      </div>
      {business.status === 'active' && (
        <div>
          <p className="text-muted-foreground">
            Manda el enlace de tu negocio para que aparten solos.
          </p>
          <ShareBusiness business={business} />
        </div>
      )}

      {isBarbershop ? (
        <BarbershopCatalog
          businessId={business.id}
          services={sortServices(courts)}
          staff={staff}
        />
      ) : (
        <Courts business={business} courts={courts} onEdit={(court) => setSheet({ court })} />
      )}

      <div className="mt-3">
        <SectionTitle>Datos y horario</SectionTitle>
        <p className="pt-2.5 text-muted-foreground">
          Los cambios aplican a los turnos libres. Las reservas hechas no se mueven.
        </p>
      </div>
      <div className="max-w-[680px]">
        {rows
          .filter(([, , step]) => step !== 'precio' || (courts.length > 0 && !isBarbershop))
          .map(([title, value, step]) => (
            <SummaryRow key={step} title={title} value={value}>
              <Link
                href={`/panel/${business.id}/negocio/${step}`}
                aria-label={`Cambiar ${title.toLowerCase()}`}
                className={actionClass('link')}
              >
                Cambiar
              </Link>
            </SummaryRow>
          ))}
      </div>

      {business.isOwner && (
        <div className="mt-3">
          <SectionTitle>Historial</SectionTitle>
          <p className="pt-2.5 text-muted-foreground">
            Quién reservó, cambió, cobró o canceló, y por dónde llegan tus clientes.
          </p>
          <GoLink href={`/panel/${business.id}/negocio/historial`} className={actionClass('link')}>
            Ver el historial
          </GoLink>
        </div>
      )}

      {business.isOwner && (
        <div className="mt-3">
          <SectionTitle>Tu plan</SectionTitle>
          <p className="pt-2.5 text-muted-foreground">
            {business.premiumUntil
              ? `Tienes Reservanza Premium hasta el ${formatDate(business.premiumUntil)}.`
              : 'Estás en el plan gratis: recibes reservas sin límite.'}
          </p>
          <GoLink href={`/panel/${business.id}/premium`} className={actionClass('link')}>
            {business.premiumUntil ? 'Ver mi plan' : 'Conocer Reservanza Premium'}
          </GoLink>
        </div>
      )}

      {team && <Team businessId={business.id} businessName={business.name} members={team} />}

      <div className="mt-3">
        <SectionTitle>Tu sesión</SectionTitle>
        <div className="mt-4">
          <LogoutButton />
        </div>
      </div>

      {sheet && (
        <CourtSheet
          business={business}
          courts={courts}
          court={sheet.court}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}

function Courts({
  business,
  courts,
  onEdit,
}: {
  business: ManagedBusiness;
  courts: Service[];
  onEdit: (court: Service) => void;
}) {
  return (
    <>
      <SectionTitle>Canchas</SectionTitle>
      {courts.length === 0 && (
        <p className="text-muted-foreground">
          Agrega tu primera cancha para empezar a recibir reservas.
        </p>
      )}
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {courts.map((court) => (
          <button
            key={court.id}
            type="button"
            aria-label={`Editar ${court.name}`}
            onClick={() => onEdit(court)}
            className="group flex cursor-pointer flex-col gap-2.5 rounded-tarjeta text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <CourtImage
              kind={court.kind}
              photo={photoUrl(court)}
              className="aspect-3/2 w-full rounded-tarjeta"
            />
            <span className="block w-full">
              <span className="block truncate text-lg font-bold group-hover:underline">
                {court.name}
              </span>
              <span className="block text-muted-foreground">
                {courtKind(court.kind).label}, {formatDuration(court.durationMinutes)}
              </span>
              <span className="block font-bold">{formatCents(court.priceCents)}</span>
              <span className="block text-[15px] text-muted-foreground">
                {business.nightStartsAt !== null && court.nightPriceCents
                  ? `${formatCents(court.nightPriceCents)} en la noche`
                  : 'por partido'}
              </span>
              {court.weekendPriceCents && (
                <span className="block text-[15px] text-muted-foreground">
                  {formatCents(court.weekendPriceCents)} fines de semana y festivos
                </span>
              )}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
