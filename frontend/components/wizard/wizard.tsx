'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { createBusiness } from '@/app/panel/actions';
import { Action, actionClass, ErrorText } from '@/components/kit';
import { Logo } from '@/components/nav/logo';
import { LogoutButton } from '@/components/nav/logout-button';
import { BarberImage } from '@/components/barber-pole';
import { plural } from '@/lib/format';
import { uploadPhoto } from '@/lib/photos';
import { joinNames } from '@/lib/staff-text';
import type { City } from '@/lib/types/api';
import { ServicesStep, StaffStep, TypeStep } from './barbershop-steps';
import {
  addTyped,
  EMPTY_DRAFT,
  isBarbershop,
  offeredServices,
  problemIn,
  toBusinessInput,
  toCourtInput,
  toServiceInput,
  toStaffInput,
  type Draft,
  type StepName,
} from './draft';
import {
  CourtsStep,
  DepositStep,
  DurationStep,
  HoursStep,
  NamesStep,
  NameStep,
  PlaceStep,
  PriceStep,
  Question,
  ReviewStep,
  type PhotoDrafts,
} from './steps';

const COURT_PHASES: StepName[][] = [
  ['tipo', 'nombre', 'lugar'],
  ['canchas', 'nombres', 'duracion'],
  ['horario', 'precio', 'anticipo', 'revisar'],
];
const BARBERSHOP_PHASES: StepName[][] = [
  ['tipo', 'nombre', 'lugar'],
  ['servicios', 'barberos'],
  ['horario', 'anticipo', 'revisar'],
];

function readDraft(key: string): Draft {
  try {
    return { ...EMPTY_DRAFT, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch {
    return EMPTY_DRAFT;
  }
}

/** Registro del negocio, una pregunta por pantalla. Lo escrito se guarda en el navegador. */
export function Wizard({ userId, cities }: { userId: string; cities: City[] }) {
  const router = useRouter();
  const requested = useSearchParams().get('paso') as StepName | null;
  const storageKey = `cupo:negocio:${userId}`;

  const [draft, setDraft] = useState(() => readDraft(storageKey));
  const [photos, setPhotos] = useState<PhotoDrafts>({});
  const [error, setError] = useState('');
  const [published, setPublished] = useState<{ id: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const returnToReview = useRef(false);

  const phases = isBarbershop(draft) ? BARBERSHOP_PHASES : COURT_PHASES;
  const steps = phases.flat();
  // Un enlace o el botón Atrás no pueden saltarse un paso sin completar.
  const requestedIndex = requested ? steps.indexOf(requested) : -1;
  const firstProblem = steps.findIndex((name) => problemIn(name, draft));
  const index = firstProblem < 0 ? requestedIndex : Math.min(requestedIndex, firstProblem);
  const step = steps[index];

  useEffect(() => {
    if (!published) localStorage.setItem(storageKey, JSON.stringify(draft));
  }, [draft, published, storageKey]);

  function change(patch: Partial<Draft>) {
    setError('');
    setDraft((current) => ({ ...current, ...patch }));
  }

  function goTo(name: StepName | null) {
    setError('');
    window.history.pushState(null, '', name ? `?paso=${name}` : window.location.pathname);
    window.scrollTo(0, 0);
  }

  function next() {
    const ready = addTyped(draft);
    setDraft(ready);
    const problem = step && problemIn(step, ready);
    if (problem) return setError(problem);
    if (step === 'revisar') return publish();
    if (returnToReview.current) {
      // Al sumar una cancha hay que ponerle precio, y al cambiar de tipo falta todo lo suyo.
      const missing = steps.find((name) => problemIn(name, ready));
      if (missing) return goTo(missing);
      returnToReview.current = false;
      return goTo('revisar');
    }
    goTo(steps[index + 1]);
  }

  function publish() {
    startSaving(async () => {
      const result = await createBusiness({
        ...toBusinessInput(draft),
        ...(isBarbershop(draft)
          ? {
              vertical: 'barbershop',
              services: offeredServices(draft).map(toServiceInput),
              staff: draft.staff.map((member) => toStaffInput(draft, member)),
            }
          : {
              vertical: 'sports_field',
              services: draft.courts.map((court) => toCourtInput(court, draft.hasNightPrice)),
            }),
      });
      if (!result.ok) return setError(result.error);

      const { id, services } = result.data;
      // Las canchas vuelven en el mismo orden en que se enviaron.
      const uploads = await Promise.all(
        (isBarbershop(draft) ? [] : draft.courts).map((court, i) =>
          photos[court.id] ? uploadPhoto(services[i].id, photos[court.id].file) : null,
        ),
      );
      if (uploads.some(Boolean)) {
        toast.error('No pudimos subir una foto. Inténtalo de nuevo desde Mi negocio.');
      }
      localStorage.removeItem(storageKey);
      setPublished({ id });
      window.scrollTo(0, 0);
    });
  }

  function choosePhoto(courtId: string, file: File) {
    setPhotos((current) => {
      if (current[courtId]) URL.revokeObjectURL(current[courtId].url);
      return { ...current, [courtId]: { file, url: URL.createObjectURL(file) } };
    });
  }

  const progress = phases.map((phase) => {
    if (published) return 100;
    const start = steps.indexOf(phase[0]);
    return (Math.min(Math.max(index - start + 1, 0), phase.length) / phase.length) * 100;
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex min-h-17 items-center justify-between px-6 py-3">
        <Logo href="/" />
        <LogoutButton />
      </header>
      <form
        id="paso"
        onSubmit={(event) => {
          event.preventDefault();
          next();
        }}
        className="mx-auto flex w-full max-w-[680px] flex-1 flex-col gap-7 px-6 pt-6 pb-12"
      >
        {published ? (
          <Published draft={draft} />
        ) : (
          <>
            {!step && <Intro />}
            {step === 'tipo' && <TypeStep draft={draft} change={change} />}
            {step === 'nombre' && <NameStep draft={draft} change={change} />}
            {step === 'lugar' && <PlaceStep draft={draft} change={change} cities={cities} />}
            {step === 'servicios' && <ServicesStep draft={draft} change={change} />}
            {step === 'barberos' && <StaffStep draft={draft} change={change} />}
            {step === 'canchas' && <CourtsStep draft={draft} change={change} />}
            {step === 'nombres' && (
              <NamesStep draft={draft} change={change} photos={photos} onPhoto={choosePhoto} />
            )}
            {step === 'duracion' && <DurationStep draft={draft} change={change} />}
            {step === 'horario' && <HoursStep draft={draft} change={change} />}
            {step === 'precio' && <PriceStep draft={draft} change={change} />}
            {step === 'anticipo' && <DepositStep draft={draft} change={change} />}
            {step === 'revisar' && (
              <ReviewStep
                draft={draft}
                photos={photos}
                onEdit={(name) => {
                  returnToReview.current = true;
                  goTo(name);
                }}
              />
            )}
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </form>
      <footer className="sticky bottom-0 z-10 bg-background">
        <div
          role="img"
          aria-label={step ? `Paso ${index + 1} de ${steps.length}` : published ? 'Listo' : 'Sin empezar'}
          className="flex gap-1.5"
        >
          {progress.map((percent, phase) => (
            <div key={phase} className="h-1.5 flex-1 bg-border">
              <div
                className="h-full bg-primary transition-[width] motion-reduce:transition-none"
                style={{ width: `${percent}%` }}
              />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-4 px-6 py-3.5">
          {step && !published && (
            <Action
              variant="link"
              disabled={saving}
              onClick={() => goTo(index > 0 ? steps[index - 1] : null)}
            >
              Atrás
            </Action>
          )}
          {published ? (
            <button
              type="button"
              onClick={() => router.push(`/panel/${published.id}`)}
              className={actionClass('primary', 'ml-auto max-sm:flex-1')}
            >
              Ir a mi agenda
            </button>
          ) : (
            <Action type="submit" form="paso" disabled={saving} className="ml-auto max-sm:flex-1">
              {saving
                ? 'Publicando…'
                : !step
                  ? 'Empezar'
                  : step === 'revisar'
                    ? 'Publicar'
                    : 'Siguiente'}
            </Action>
          )}
        </div>
      </footer>
    </div>
  );
}

const INTRO = [
  ['Cuéntanos de tu negocio', 'Cómo se llama y dónde queda.'],
  ['Agrega lo que ofreces', 'Tus canchas, o tus servicios y quién los hace.'],
  [
    'Pon tu horario y publica',
    'Con tu horario armamos la agenda completa. No creas los turnos uno por uno.',
  ],
];

function Intro() {
  return (
    <>
      <Question title="Pon tu negocio a recibir reservas" />
      <ol>
        {INTRO.map(([title, text], i) => (
          <li key={title} className="flex gap-5 border-b py-5.5 last:border-b-0">
            <span className="w-6 shrink-0 font-heading text-2xl font-semibold">{i + 1}</span>
            <div>
              <h2 className="font-heading text-xl font-semibold">{title}</h2>
              <p className="text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

const COURT_NEXT = [
  [
    'Cuando alguien reserve',
    'El turno sale ocupado en tu agenda, con el nombre y el celular del cliente.',
  ],
  [
    'Cuando te llamen a apartar',
    'Toca el turno libre y escribe el nombre. Así nadie más lo reserva.',
  ],
  ['Cuando no puedas abrir', 'Cierra un turno, una cancha o el día completo desde la agenda.'],
];

const BARBERSHOP_NEXT = [
  [
    'Cuando alguien reserve',
    'La cita sale en la agenda de su barbero, con el nombre, el celular y el servicio.',
  ],
  [
    'Cuando llegue alguien sin cita',
    'Toca un espacio libre y anótalo. Así nadie más toma esa hora.',
  ],
  [
    'Cuando un barbero no pueda venir',
    'Cierra su día desde la agenda. Los demás siguen recibiendo reservas.',
  ],
];

function PublishedBarbershop({ names }: { names: string[] }) {
  return (
    <>
      <BarberImage className="aspect-3/2 w-45 rounded-[14px]" />
      <Question title="Publicado. Ya te pueden reservar">
        {names.length === 1
          ? `La agenda de ${names[0]} ya está abierta`
          : `Las agendas de ${joinNames(names)} ya están abiertas`}
        , todas las semanas.
      </Question>
    </>
  );
}

function Published({ draft }: { draft: Draft }) {
  const steps = isBarbershop(draft) ? BARBERSHOP_NEXT : COURT_NEXT;
  return (
    <>
      {isBarbershop(draft) ? (
        <PublishedBarbershop names={draft.staff.map(({ name }) => name)} />
      ) : (
        <PublishedCourts courts={draft.courts.length} />
      )}
      <div className="flex flex-col gap-4.5">
        {steps.map(([title, text]) => (
          <div key={title}>
            <h2 className="font-heading text-[19px] font-semibold">{title}</h2>
            <p className="text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
    </>
  );
}

function PublishedCourts({ courts }: { courts: number }) {
  return (
    <>
      <svg viewBox="0 0 120 80" aria-hidden="true" className="w-45 rounded-[14px]">
        <rect width="120" height="80" className="fill-primary" />
        <path
          d="M8 8H112V72H8ZM60 8V72"
          fill="none"
          stroke="#fff"
          strokeWidth="1.6"
          opacity=".55"
        />
        <path
          d="M44 41L56 53L78 29"
          fill="none"
          stroke="#fff"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <Question title="Publicado. Ya te pueden reservar">
        {plural(courts, 'cancha quedó abierta', 'canchas quedaron abiertas')} con sus turnos
        listos, todas las semanas.
      </Question>
    </>
  );
}
