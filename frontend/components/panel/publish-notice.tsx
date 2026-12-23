'use client';

import { publishBusiness } from '@/app/panel/actions';
import { Action } from '@/components/kit';
import type { ManagedBusiness } from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

/** Negocios que todavía no reciben reservas de clientes. */
export function PublishNotice({ business }: { business: ManagedBusiness }) {
  const { pending, error, submit } = useSubmit();
  const suspended = business.status === 'suspended';
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-notice px-4.5 py-3.5 text-notice-foreground">
      <p>
        <strong className="text-foreground">
          {suspended ? 'Tu negocio está suspendido.' : 'Tu negocio no está publicado.'}
        </strong>{' '}
        Los clientes no lo encuentran ni pueden reservar.
        {error && (
          <span role="alert" className="block font-semibold text-destructive">
            {error}
          </span>
        )}
      </p>
      {!suspended && business.isOwner && (
        <Action
          disabled={pending}
          onClick={() =>
            submit(
              () => publishBusiness(business.id),
              () => notify('Publicado. Ya te pueden reservar'),
            )
          }
        >
          Publicar
        </Action>
      )}
    </section>
  );
}
