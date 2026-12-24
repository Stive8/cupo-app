'use client';

import { publishBusiness } from '@/app/panel/actions';
import { Action } from '@/components/kit';
import type { ManagedBusiness } from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

/** Negocios que todavía no reciben reservas de clientes. */
export function PublishNotice({ business }: { business: ManagedBusiness }) {
  const { pending, error, submit } = useSubmit();
  const { status, reviewNote } = business;
  const [title, text] =
    status === 'suspended'
      ? ['Tu negocio está suspendido.', 'Los clientes no lo encuentran ni pueden reservar.']
      : reviewNote
        ? ['Falta algo para publicarlo.', 'Corrígelo y envíalo otra vez.']
        : [
            'Estamos revisando tu negocio.',
            'Comprobamos que cada negocio exista antes de publicarlo, y te avisamos al correo. Mientras tanto puedes usar tu agenda.',
          ];
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-tarjeta bg-notice px-4.5 py-3.5 text-notice-foreground">
      <p className="min-w-0 flex-1 basis-70">
        <strong className="text-foreground">{title}</strong> {text}
        {reviewNote && (
          <span className="block font-semibold text-foreground">La razón: {reviewNote}</span>
        )}
        {error && (
          <span role="alert" className="block font-semibold text-destructive">
            {error}
          </span>
        )}
      </p>
      {status === 'pending' && reviewNote && business.isOwner && (
        <Action
          disabled={pending}
          onClick={() =>
            submit(
              () => publishBusiness(business.id),
              () => notify('Enviado. Lo revisamos otra vez'),
            )
          }
        >
          {pending ? 'Enviando…' : 'Enviar otra vez'}
        </Action>
      )}
    </section>
  );
}
