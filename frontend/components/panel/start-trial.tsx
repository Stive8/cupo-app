'use client';

import { startPremiumTrial } from '@/app/panel/actions';
import { Action, ErrorText } from '@/components/kit';
import { notify, useSubmit } from './use-submit';

/** Los días de prueba empiezan con un toque, sin pedir datos de pago. */
export function StartTrial({ businessId, days }: { businessId: string; days: number }) {
  const { pending, error, submit } = useSubmit();
  return (
    <div className="mt-5 flex flex-col items-start gap-3">
      <Action
        disabled={pending}
        onClick={() =>
          submit(
            () => startPremiumTrial(businessId),
            () => notify(`Listo: tienes Reservanza Premium por ${days} días`),
          )
        }
      >
        {pending ? 'Activando…' : `Probar ${days} días gratis`}
      </Action>
      <p className="text-muted-foreground">
        No pedimos tarjeta. Al terminar vuelves al plan gratis, sin cobros.
      </p>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
