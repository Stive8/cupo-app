'use client';

import { useState } from 'react';
import { Action, ErrorText } from '@/components/kit';
import { useSubmit } from '@/components/panel/use-submit';
import { Sheet } from '@/components/sheet';
import { formatCents } from '@/lib/format';
import { cancelBooking } from './actions';

/** Pregunta una vez, diciendo antes qué pasa con el anticipo. */
export function CancelBooking({
  link,
  isPaid,
  mayHavePaid,
  keptCents,
  refundCents,
}: {
  link: string;
  isPaid: boolean;
  /** Le paga al negocio por fuera: solo él sabe si ya lo hizo. */
  mayHavePaid: boolean;
  keptCents: number;
  refundCents: number;
}) {
  const [open, setOpen] = useState(false);
  const { pending, error, setError, submit } = useSubmit();

  const money = mayHavePaid
    ? 'Hazlo solo si no has pagado. Si ya le pagaste al negocio, escríbele primero.'
    : !isPaid
      ? 'No has pagado nada.'
      : [
        keptCents > 0 &&
          `El negocio se queda con el anticipo de ${formatCents(keptCents)}, porque falta menos de un día.`,
        refundCents > 0 && `El negocio te devuelve ${formatCents(refundCents)}.`,
      ]
        .filter(Boolean)
        .join(' ');

  return (
    <>
      <Action
        variant="link"
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        Cancelar la reserva
      </Action>
      {open && (
        <Sheet
          title="¿Cancelar esta reserva?"
          description={`La hora queda libre para otra persona. ${money}`}
          onClose={() => setOpen(false)}
        >
          <ErrorText>{error}</ErrorText>
          <Action
            variant="danger"
            disabled={pending}
            onClick={() =>
              submit(
                () => cancelBooking(link, refundCents, keptCents),
                () => setOpen(false),
              )
            }
          >
            {pending ? 'Cancelando…' : 'Sí, cancelar'}
          </Action>
          <Action variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
            No, la mantengo
          </Action>
        </Sheet>
      )}
    </>
  );
}
