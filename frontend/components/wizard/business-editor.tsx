'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { updateBusiness, updateCourt, type BusinessInput } from '@/app/panel/actions';
import { Action, ErrorText } from '@/components/kit';
import { notify, useSubmit } from '@/components/panel/use-submit';
import type { City } from '@/lib/types/api';
import { problemIn, toBusinessInput, toPriceInput, type CourtDraft, type Draft } from './draft';
import type { EditableStep } from './editable';
import { DepositStep, HoursStep, NameStep, PlaceStep, PriceStep } from './steps';

const FIELDS: Record<EditableStep, (keyof BusinessInput)[]> = {
  nombre: ['name', 'phone'],
  lugar: ['cityCode', 'address'],
  horario: ['openingHours', 'hasHolidayHours', 'holidayHours'],
  precio: ['nightStartsAt'],
  anticipo: ['depositPercentage', 'directPayment'],
};

/** Las mismas preguntas del registro, una a la vez, para cambiar un dato. */
export function BusinessEditor({
  businessId,
  section,
  initial,
  cities,
  isOwner,
  hasAccount,
}: {
  businessId: string;
  section: EditableStep;
  initial: Draft;
  cities: City[];
  /** El encargado no ve ni cambia a dónde llega la plata. */
  isOwner: boolean;
  /** Si el dueño ya puso a dónde le pagan el anticipo. */
  hasAccount: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const { pending, error, setError, submit } = useSubmit();
  const back = `/panel/${businessId}/negocio`;

  const change = (patch: Partial<Draft>) => {
    setError('');
    setDraft((current) => ({ ...current, ...patch }));
  };

  async function saveAll() {
    if (section === 'precio') {
      // Primero las canchas: si algo falla, el negocio no queda cobrando un precio que no existe.
      for (const [i, court] of draft.courts.entries()) {
        const before = initial.courts[i];
        // El de noche se conserva aunque hoy no se use, por si vuelve a cobrarlo.
        const toInput = (each: CourtDraft, { hasWeekendPrice }: Draft) =>
          toPriceInput(each, { hasNightPrice: each.nightPrice > 0, hasWeekendPrice });
        const prices = toInput(court, draft);
        if (JSON.stringify(prices) === JSON.stringify(toInput(before, initial))) continue;
        const result = await updateCourt(court.id, prices);
        if (!result.ok) return result;
      }
    }
    const input = toBusinessInput(draft);
    return updateBusiness(
      businessId,
      Object.fromEntries(
        FIELDS[section]
          .filter((field) => isOwner || field !== 'directPayment')
          .map((field) => [field, input[field]]),
      ),
    );
  }

  function save(event: FormEvent) {
    event.preventDefault();
    // El encargado no ve la cuenta, así que tampoco se le pide.
    const problem = section === 'anticipo' && !isOwner ? '' : problemIn(section, draft);
    if (problem) return setError(problem);
    submit(saveAll, () => {
      router.push(back);
      notify('Cambios guardados');
    });
  }

  const props = { draft, change };
  return (
    <form onSubmit={save} className="mx-auto flex w-full max-w-[680px] flex-col gap-7 pt-4">
      {section === 'nombre' && <NameStep {...props} />}
      {section === 'lugar' && <PlaceStep {...props} cities={cities} />}
      {section === 'horario' && <HoursStep {...props} />}
      {section === 'precio' && <PriceStep {...props} />}
      {section === 'anticipo' && <DepositStep {...props} forStaff={isOwner ? null : { hasAccount }} />}
      <p className="text-muted-foreground">
        Los cambios aplican a los turnos libres. Las reservas hechas no se mueven.
      </p>
      <ErrorText>{error}</ErrorText>
      <div className="flex items-center justify-between gap-4">
        <Action variant="link" disabled={pending} onClick={() => router.push(back)}>
          Descartar
        </Action>
        <Action type="submit" disabled={pending} className="max-sm:flex-1">
          {pending ? 'Guardando…' : 'Guardar'}
        </Action>
      </div>
    </form>
  );
}
