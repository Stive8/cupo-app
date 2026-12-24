'use client';

import { useState } from 'react';
import { Action, actionClass, Detail, ErrorText, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { notify, useSubmit } from '@/components/panel/use-submit';
import { whatsappUrl } from '@/lib/booking-text';
import { formatDate, formatPhone } from '@/lib/format';
import type { AdminBusiness, BusinessStatus } from '@/lib/types/api';
import { VERTICALS, type OpenVertical } from '@/lib/verticals';
import { reviewBusiness } from './actions';

/** En qué va la revisión de un negocio. */
export function reviewLabel({ status, reviewedAt, reviewNote }: AdminBusiness): string {
  if (status === 'suspended') return 'Suspendido';
  if (status === 'pending') return reviewNote ? 'Esperando que el dueño corrija' : 'Por revisar';
  return reviewedAt ? `Revisado el ${formatDate(reviewedAt)}` : 'Publicado sin revisar';
}

/** Le toca a quien administra: es nuevo, o cambió de nombre o de lugar. */
export const needsReview = ({ status, reviewedAt, reviewNote }: AdminBusiness) =>
  (status === 'pending' && !reviewNote) || (status === 'active' && !reviewedAt);

const verticalName = (vertical: string) =>
  vertical in VERTICALS ? VERTICALS[vertical as OpenVertical].name : 'Otro';

const searchUrl = (base: string, name: string, query: string) =>
  `${base}?${new URLSearchParams({ [name]: query })}`;

/** Los datos para comprobar que un negocio existe, y la decisión. */
function ReviewSection({
  business,
  onDone,
}: {
  business: AdminBusiness;
  onDone: () => void;
}) {
  const { pending, error, setError, submit } = useSubmit();
  const [refusing, setRefusing] = useState<Exclude<BusinessStatus, 'active'> | null>(null);
  const [note, setNote] = useState('');
  const { id, name, address, city, phone, status, reviewNote } = business;
  const place = `${name}, ${address}, ${city}, Colombia`;
  const link = actionClass('link', 'px-0');

  const decide = (next: BusinessStatus, done: string) =>
    submit(
      () => reviewBusiness(id, next, next === 'active' ? undefined : note),
      () => {
        onDone();
        notify(done);
      },
    );

  if (refusing) {
    const suspends = refusing === 'suspended';
    return (
      <div className="flex flex-col gap-3">
        <p>
          {suspends
            ? 'Deja de salir en Reservanza y nadie más puede reservar. Las reservas hechas siguen en pie.'
            : 'No se publica todavía. El dueño lo corrige y te lo vuelve a enviar.'}
        </p>
        <TextField
          label={suspends ? '¿Por qué lo suspendes?' : '¿Qué le falta?'}
          hint="lo lee el dueño"
          value={note}
          onChange={({ target }) => {
            setNote(target.value);
            setError('');
          }}
          placeholder={suspends ? '' : 'Ej.: No encontramos la dirección'}
          maxLength={300}
        />
        <ErrorText>{error}</ErrorText>
        <Action
          variant={suspends ? 'danger' : 'primary'}
          disabled={pending}
          onClick={() =>
            note.trim()
              ? decide(refusing, suspends ? 'Negocio suspendido' : 'Se lo dijimos al dueño')
              : setError('Escribe la razón, para que el dueño la vea')
          }
        >
          {pending ? 'Guardando…' : suspends ? 'Suspender' : 'Enviar al dueño'}
        </Action>
        <Action variant="secondary" disabled={pending} onClick={() => setRefusing(null)}>
          Volver
        </Action>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Detail label="Tipo">{verticalName(business.vertical)}</Detail>
        <Detail label="Dirección">{`${address}, ${city}`}</Detail>
        <Detail label="Celular">{phone ? formatPhone(phone) : 'Sin celular'}</Detail>
        <Detail label="Dueño">{business.ownerName}</Detail>
        {business.ownerEmail && <Detail label="Correo">{business.ownerEmail}</Detail>}
        <Detail label="Se registró">{formatDate(business.createdAt)}</Detail>
        {reviewNote && <Detail label="Le dijiste">{reviewNote}</Detail>}
      </div>
      {needsReview(business) && (
        <p className="text-muted-foreground">
          Antes de aprobarlo, búscalo en el mapa, llama o escribe a su celular, y pide una foto del
          local si tienes dudas.
        </p>
      )}
      <div className="flex flex-wrap gap-x-5">
        <a
          href={`${searchUrl('https://www.google.com/maps/search/', 'query', place)}&api=1`}
          target="_blank"
          rel="noreferrer"
          className={link}
        >
          Ver en el mapa
        </a>
        <a
          href={searchUrl('https://www.google.com/search', 'q', `${name} ${city}`)}
          target="_blank"
          rel="noreferrer"
          className={link}
        >
          Buscar en Google
        </a>
        {phone && (
          <a
            href={whatsappUrl(
              phone,
              `Hola. Te escribo de Reservanza para confirmar los datos de ${name} antes de publicarlo.`,
            )}
            target="_blank"
            rel="noreferrer"
            className={link}
          >
            Escribirle
          </a>
        )}
      </div>
      <ErrorText>{error}</ErrorText>
      {(status !== 'active' || !business.reviewedAt) && (
        <Action
          disabled={pending}
          onClick={() =>
            decide('active', status === 'active' ? 'Quedó revisado' : `${name} ya está publicado`)
          }
        >
          {pending
            ? 'Guardando…'
            : status === 'active'
              ? 'Sí existe, marcar como revisado'
              : 'Aprobar y publicar'}
        </Action>
      )}
      {status === 'pending' && !reviewNote && (
        <Action variant="secondary" disabled={pending} onClick={() => setRefusing('pending')}>
          Le falta algo
        </Action>
      )}
      {status !== 'suspended' && (
        <Action
          variant="link"
          className="text-destructive"
          disabled={pending}
          onClick={() => setRefusing('suspended')}
        >
          Suspender negocio
        </Action>
      )}
    </div>
  );
}

export function ReviewSheet({
  business,
  onClose,
}: {
  business: AdminBusiness;
  onClose: () => void;
}) {
  return (
    <Sheet title={business.name} description={reviewLabel(business)} onClose={onClose}>
      <ReviewSection business={business} onDone={onClose} />
    </Sheet>
  );
}
