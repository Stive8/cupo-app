'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createCourt, removeCourt, updateCourt } from '@/app/panel/actions';
import { CourtImage, photoUrl } from '@/components/court-image';
import { Action, Chip, ErrorText, Option, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { DURATIONS, PhotoInput, PriceField } from '@/components/wizard/steps';
import { priceProblem } from '@/components/wizard/draft';
import { COURT_KINDS, courtKind, nextCourtName } from '@/lib/courts';
import { formatDuration, formatMinute } from '@/lib/format';
import { uploadPhoto } from '@/lib/photos';
import type { ManagedBusiness, Service } from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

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
  const [price, setPrice] = useState((twin?.priceCents ?? 0) / 100);
  const [nightPrice, setNightPrice] = useState(
    (twin?.nightPriceCents ?? twin?.priceCents ?? 0) / 100,
  );
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);

  const hasNight = business.nightStartsAt !== null;
  const durations = [...new Set([...DURATIONS, duration])].sort((a, b) => a - b);

  function chooseKind(next: string) {
    setKind(next);
    setError('');
    const same = courts.find((other) => other.kind === next);
    if (court || !same) return;
    setDuration(same.durationMinutes);
    setPrice(same.priceCents / 100);
    setNightPrice((same.nightPriceCents ?? same.priceCents) / 100);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre.');
    const problem = priceProblem(price, hasNight ? nightPrice : null);
    if (problem) return setError(problem);
    const input = {
      name,
      kind,
      durationMinutes: duration,
      priceCents: price * 100,
      nightPriceCents: hasNight ? nightPrice * 100 : null,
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
              className="aspect-5/2 rounded-[14px]"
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
              {Object.entries(COURT_KINDS).map(([id, { label }]) => (
                <Chip key={id} selected={id === kind} onClick={() => chooseKind(id)}>
                  {label}
                </Chip>
              ))}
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
        <PriceField
          label={
            hasNight
              ? `Precio hasta las ${formatMinute(business.nightStartsAt!)}`
              : 'Precio por partido'
          }
          value={price}
          onChange={(pesos) => {
            setPrice(pesos);
            setError('');
          }}
        />
        {hasNight && (
          <PriceField
            label={`Precio desde las ${formatMinute(business.nightStartsAt!)}`}
            value={nightPrice}
            onChange={(pesos) => {
              setNightPrice(pesos);
              setError('');
            }}
          />
        )}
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
