'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createCourt, removeCourt, updateCourt } from '@/app/panel/actions';
import { CourtImage, photoUrl } from '@/components/court-image';
import { Action, Chip, ErrorText, Option, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { DURATIONS, OtherKind, PhotoInput, PriceFields } from '@/components/wizard/steps';
import { priceProblem, toPriceInput, type Prices } from '@/components/wizard/draft';
import { COURT_KINDS, courtKind, nextCourtName } from '@/lib/courts';
import { formatDuration } from '@/lib/format';
import { uploadPhoto } from '@/lib/photos';
import type { ManagedBusiness, Service } from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

/** Los precios de una cancha en pesos; lo que no tenga aparte empieza igual al de siempre. */
function pricesOf(court?: Service): Prices {
  const price = court?.priceCents ?? 0;
  const nightPrice = court?.nightPriceCents ?? price;
  const weekendPrice = court?.weekendPriceCents ?? price;
  const weekendNightPrice =
    court?.weekendNightPriceCents ?? court?.weekendPriceCents ?? nightPrice;
  return {
    price: price / 100,
    nightPrice: nightPrice / 100,
    weekendPrice: weekendPrice / 100,
    weekendNightPrice: weekendNightPrice / 100,
  };
}

/** Agrega una cancha, o edita la que recibe. */
export function CourtSheet({
  business,
  courts,
  court,
  onClose,
}: {
  business: ManagedBusiness;
  courts: Service[];
  court: Service | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { pending, error, setError, submit } = useSubmit();
  const [kind, setKind] = useState(court?.kind ?? courts[0]?.kind ?? null);
  // Una cancha nueva empieza igual a otra del mismo tipo.
  const twin = court ?? courts.find((other) => other.kind === kind) ?? courts[0];
  const [name, setName] = useState(court?.name ?? nextCourtName(courts));
  const [duration, setDuration] = useState(twin?.durationMinutes ?? 60);
  const [prices, setPrices] = useState(() => pricesOf(twin));
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);

  const rules = {
    hasNightPrice: business.nightStartsAt !== null,
    hasWeekendPrice: courts.some((other) => other.weekendPriceCents !== null),
  };
  const durations = [...new Set([...DURATIONS, duration])].sort((a, b) => a - b);

  const kinds = [
    ...new Set([
      ...Object.keys(COURT_KINDS),
      ...[...courts.map((other) => other.kind), kind].flatMap((id) => (id ? [id] : [])),
    ]),
  ];

  function chooseKind(next: string) {
    setKind(next);
    setError('');
    const same = courts.find((other) => other.kind === next);
    if (court || !same) return;
    setDuration(same.durationMinutes);
    setPrices(pricesOf(same));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre.');
    const problem = priceProblem(prices, rules);
    if (problem) return setError(problem);
    const input = {
      name,
      kind,
      durationMinutes: duration,
      ...toPriceInput(prices, rules),
    };
    submit(
      () => (court ? updateCourt(court.id, input) : createCourt(business.id, input)),
      () => {
        onClose();
        notify(court ? 'Cambios guardados' : 'Cancha agregada. Ya la pueden reservar');
      },
    );
  }

  async function changePhoto(file: File) {
    setUploading(true);
    setError('');
    const problem = await uploadPhoto(court!.id, file);
    setUploading(false);
    if (problem) return setError(problem);
    router.refresh();
    onClose();
    notify('Foto guardada');
  }

  if (court && removing) {
    return (
      <Sheet title={`Quitar ${court.name}`} onClose={onClose}>
        <p>Deja de salir en tu agenda y nadie más la podrá reservar. No se puede deshacer.</p>
        <ErrorText>{error}</ErrorText>
        <Action
          variant="danger"
          disabled={pending}
          onClick={() =>
            submit(
              () => removeCourt(court.id),
              () => {
                onClose();
                notify('Cancha quitada');
              },
            )
          }
        >
          Quitar cancha
        </Action>
        <Action variant="secondary" disabled={pending} onClick={() => setRemoving(false)}>
          Conservar cancha
        </Action>
      </Sheet>
    );
  }

  return (
    <Sheet
      title={court ? `Editar ${court.name}` : 'Agregar cancha'}
      description={court ? courtKind(court.kind).label : 'Usa el mismo horario de tu negocio'}
      onClose={onClose}
    >
      <form onSubmit={save} className="flex flex-col gap-4.5">
        {court ? (
          <div className="relative">
            <CourtImage
              kind={court.kind}
              photo={photoUrl(court)}
              alt={court.name}
              className="aspect-5/2 rounded-tarjeta"
            />
            <PhotoInput
              label={
                uploading ? 'Subiendo…' : court.photoUpdatedAt ? 'Cambiar foto' : 'Agregar foto'
              }
              disabled={uploading}
              onFile={changePhoto}
            />
          </div>
        ) : (
          <div>
            <p className="mb-1.5 font-semibold">¿De qué tipo?</p>
            <div className="flex flex-wrap gap-2">
              {kinds.map((id) => (
                <Chip key={id} selected={id === kind} onClick={() => chooseKind(id)}>
                  {courtKind(id).label}
                </Chip>
              ))}
            </div>
            <div className="mt-3">
              <OtherKind onAdd={chooseKind} />
            </div>
          </div>
        )}
        <TextField
          label="Nombre"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError('');
          }}
          maxLength={120}
        />
        <div>
          <p className="mb-1.5 font-semibold">Duración del partido</p>
          <div className="grid grid-cols-3 gap-2">
            {durations.map((minutes) => (
              <Option
                key={minutes}
                selected={minutes === duration}
                onClick={() => setDuration(minutes)}
                className="px-1 py-3 text-center font-semibold"
              >
                {formatDuration(minutes)}
              </Option>
            ))}
          </div>
        </div>
        <PriceFields
          prices={prices}
          rules={rules}
          nightStartsAt={business.nightStartsAt ?? 0}
          onChange={(patch) => {
            setPrices((current) => ({ ...current, ...patch }));
            setError('');
          }}
        />
        {court && (
          <p className="text-[15px] text-muted-foreground">
            Aplica a los turnos libres. Las reservas hechas conservan su hora y su precio.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending || uploading}>
          {pending ? 'Guardando…' : court ? 'Guardar cambios' : 'Agregar cancha'}
        </Action>
        {court && (
          <Action
            variant="link"
            className="text-destructive"
            onClick={() => {
              setError('');
              setRemoving(true);
            }}
          >
            Quitar cancha
          </Action>
        )}
      </form>
    </Sheet>
  );
}
