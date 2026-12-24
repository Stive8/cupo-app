'use client';

import { useState } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { Action, Chip, Detail, ErrorText, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { notify, useSubmit } from '@/components/panel/use-submit';
import { formatCents, formatDate, formatPhone, plainText, plural } from '@/lib/format';
import { PREMIUM_KINDS } from '@/lib/premium';
import type { AdminBusiness, PremiumKind } from '@/lib/types/api';
import { grantPremium, undoPremium } from './actions';
import { needsReview, reviewLabel, ReviewSheet } from './reviews';

const REASONS: { kind: PremiumKind; months: number }[] = [
  { kind: 'paid', months: 1 },
  { kind: 'founder', months: 6 },
  { kind: 'courtesy', months: 1 },
];
const MONTHS = [1, 3, 6, 12];
const PRICE_CENTS = 1_990_000;

const planOf = ({ until, kind, usedTrial }: AdminBusiness) =>
  until
    ? `${PREMIUM_KINDS[kind!].label}, hasta el ${formatDate(until)}`
    : usedTrial
      ? 'Gratis, ya usó la prueba'
      : 'Gratis';

const VIEWS = [
  ['revisar', 'Revisar negocios'],
  ['premium', 'Reservanza Premium'],
] as const;

/** Lo que hace a mano quien administra Reservanza: comprobar negocios y activar Premium. */
export function Admin({ businesses }: { businesses: AdminBusiness[] }) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('revisar');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const open = businesses.find(({ id }) => id === openId);
  const text = plainText(search);
  const isReview = view === 'revisar';
  const waiting = businesses.filter(needsReview).length;
  const active = businesses.filter(({ until }) => until).length;
  const found = businesses
    .filter(({ name, ownerName, ownerEmail, city }) =>
      [name, ownerName, ownerEmail ?? '', city].some((value) => plainText(value).includes(text)),
    )
    // Primero los que nadie puede reservar todavía, y después los que faltan por mirar.
    .sort((a, b) => (isReview ? rank(a) - rank(b) : 0));

  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Qué quieres hacer">
        {VIEWS.map(([id, label]) => (
          <Chip key={id} selected={id === view} onClick={() => setView(id)}>
            {label}
          </Chip>
        ))}
      </div>
      <div>
        <h1 className="titulo-1">{isReview ? 'Revisar negocios' : 'Reservanza Premium'}</h1>
        <p className="text-muted-foreground">
          {!isReview
            ? `${active} de ${plural(businesses.length, 'negocio lo tiene', 'negocios lo tienen')} activo.`
            : waiting > 0
              ? `${plural(waiting, 'negocio está', 'negocios están')} por revisar.`
              : 'No hay negocios por revisar.'}
        </p>
      </div>
      <TextField
        label="Buscar negocio"
        hideLabel
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Busca por negocio, dueño, correo o ciudad"
      />
      <div>
        {found.map((business) => {
          const stands = isReview ? needsReview(business) : business.until;
          return (
            <button
              key={business.id}
              type="button"
              onClick={() => setOpenId(business.id)}
              className="flex min-h-16 w-full cursor-pointer items-center gap-4 border-b py-3.5 text-left outline-none hover:bg-muted/60 focus-visible:bg-accent"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{business.name}</span>
                <span className="block text-[15px] text-muted-foreground">
                  {business.ownerName}, {business.city}
                </span>
                <span className={stands ? 'block font-semibold text-primary' : 'block'}>
                  {isReview ? reviewLabel(business) : planOf(business)}
                </span>
              </span>
              <ChevronRightIcon
                className="size-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </button>
          );
        })}
        {found.length === 0 && <p className="text-lg text-muted-foreground">Ningún negocio así.</p>}
      </div>
      {open &&
        (isReview ? (
          <ReviewSheet business={open} onClose={() => setOpenId(null)} />
        ) : (
          <GrantSheet business={open} onClose={() => setOpenId(null)} />
        ))}
    </>
  );
}

const rank = (business: AdminBusiness) =>
  needsReview(business) ? (business.status === 'pending' ? 0 : 1) : 2;

function GrantSheet({ business, onClose }: { business: AdminBusiness; onClose: () => void }) {
  const { pending, error, submit } = useSubmit();
  const [kind, setKind] = useState<PremiumKind>('paid');
  const [months, setMonths] = useState(1);
  const time = plural(months, 'mes', 'meses');

  return (
    <Sheet title={business.name} description={planOf(business)} onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        <Detail label="Dueño">{business.ownerName}</Detail>
        {business.ownerEmail && <Detail label="Correo">{business.ownerEmail}</Detail>}
        {business.phone && <Detail label="Celular">{formatPhone(business.phone)}</Detail>}
      </div>
      <div role="group" aria-label="¿Por qué?">
        <p className="mb-1.5 font-semibold">¿Por qué lo activas?</p>
        <div className="flex flex-wrap gap-2">
          {REASONS.map((reason) => (
            <Chip
              key={reason.kind}
              selected={reason.kind === kind}
              onClick={() => {
                setKind(reason.kind);
                setMonths(reason.months);
              }}
            >
              {PREMIUM_KINDS[reason.kind].label}
            </Chip>
          ))}
        </div>
      </div>
      <div role="group" aria-label="¿Por cuánto tiempo?">
        <p className="mb-1.5 font-semibold">¿Por cuánto tiempo?</p>
        <div className="flex flex-wrap gap-2">
          {MONTHS.map((count) => (
            <Chip key={count} selected={count === months} onClick={() => setMonths(count)}>
              {plural(count, 'mes', 'meses')}
            </Chip>
          ))}
        </div>
      </div>
      <p className="text-muted-foreground">
        {kind === 'paid'
          ? `Confirma antes que te pagó ${formatCents(months * PRICE_CENTS)}.`
          : 'No se anota ningún pago.'}
        {business.until && ' El tiempo se suma al que ya tiene.'}
      </p>
      <ErrorText>{error}</ErrorText>
      <Action
        disabled={pending}
        onClick={() =>
          submit(
            () => grantPremium(business.id, kind, months),
            () => {
              onClose();
              notify(`${business.name}: ${time} de Premium`, () => undoPremium(business.id));
            },
          )
        }
      >
        {pending ? 'Guardando…' : `Activar ${time}`}
      </Action>
      {business.until && (
        <Action
          variant="link"
          className="text-destructive"
          disabled={pending}
          onClick={() =>
            submit(
              () => undoPremium(business.id),
              () => {
                onClose();
                notify('Se quitó lo último que se había activado');
              },
            )
          }
        >
          Quitar lo último que se activó
        </Action>
      )}
    </Sheet>
  );
}
