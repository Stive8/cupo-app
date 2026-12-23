'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { createBusiness } from '@/app/panel/actions';
import { Action, actionClass, ErrorText } from '@/components/kit';
import { Logo } from '@/components/nav/logo';
import { LogoutButton } from '@/components/nav/logout-button';
import { plural } from '@/lib/format';
import { uploadPhoto } from '@/lib/photos';
import type { City } from '@/lib/types/api';
import {
  EMPTY_DRAFT,
  problemIn,
  toBusinessInput,
  toCourtInput,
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

const PHASES: StepName[][] = [
  ['nombre', 'lugar'],
  ['canchas', 'nombres', 'duracion'],
  ['horario', 'precio', 'anticipo', 'revisar'],
];
const STEPS = PHASES.flat();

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
  const [published, setPublished] = useState<{ id: string; courts: number } | null>(null);
  const [saving, startSaving] = useTransition();
  const returnToReview = useRef(false);

  // Un enlace o el botón Atrás no pueden saltarse un paso sin completar.
  const requestedIndex = requested ? STEPS.indexOf(requested) : -1;
  const firstProblem = STEPS.findIndex((name) => problemIn(name, draft));
  const index = firstProblem < 0 ? requestedIndex : Math.min(requestedIndex, firstProblem);
  const step = STEPS[index];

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
    const problem = step && problemIn(step, draft);
    if (problem) return setError(problem);
    if (step === 'revisar') return publish();
    if (returnToReview.current) {
      // Al sumar una cancha de otro tipo hay que ponerle precio.
      if (problemIn('precio', draft)) return goTo('precio');
      returnToReview.current = false;
      return goTo('revisar');
    }
    goTo(STEPS[index + 1]);
  }

  function publish() {
    startSaving(async () => {
      const result = await createBusiness({
        ...toBusinessInput(draft),
        services: draft.courts.map((court) => toCourtInput(court, draft.hasNightPrice)),
      });
      if (!result.ok) return setError(result.error);

      const { id, services } = result.data;
      // Las canchas vuelven en el mismo orden en que se enviaron.
      const uploads = await Promise.all(
        draft.courts.map((court, i) =>
          photos[court.id] ? uploadPhoto(services[i].id, photos[court.id].file) : null,
        ),
      );
      if (uploads.some(Boolean)) {
        toast.error('No pudimos subir una foto. Inténtalo de nuevo desde Mi negocio.');
      }
      localStorage.removeItem(storageKey);
      setPublished({ id, courts: services.length });
      window.scrollTo(0, 0);
    });
  }

  function choosePhoto(courtId: string, file: File) {
    setPhotos((current) => {
      if (current[courtId]) URL.revokeObjectURL(current[courtId].url);
      return { ...current, [courtId]: { file, url: URL.createObjectURL(file) } };
    });
  }

  const progress = PHASES.map((phase) => {
    if (published) return 100;
    const start = STEPS.indexOf(phase[0]);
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
          <Published courts={published.courts} />
        ) : (
          <>
            {!step && <Intro />}
            {step === 'nombre' && <NameStep draft={draft} change={change} />}
            {step === 'lugar' && <PlaceStep draft={draft} change={change} cities={cities} />}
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
          aria-label={step ? `Paso ${index + 1} de ${STEPS.length}` : published ? 'Listo' : 'Sin empezar'}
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
              onClick={() => goTo(index > 0 ? STEPS[index - 1] : null)}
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
                    ? 'Publicar canchas'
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
  ['Agrega tus canchas', 'Cuántas tienes, de qué tipo y cuánto dura un partido.'],
  [
    'Pon horario y precio, y publica',
    'Con tu horario armamos la agenda completa. No creas los turnos uno por uno.',
  ],
];

function Intro() {
  return (
    <>
      <Question title="Pon tus canchas a recibir reservas" />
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

const NEXT_STEPS = [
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

function Published({ courts }: { courts: number }) {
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
      <div className="flex flex-col gap-4.5">
        {NEXT_STEPS.map(([title, text]) => (
          <div key={title}>
            <h2 className="font-heading text-[19px] font-semibold">{title}</h2>
            <p className="text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
    </>
  );
}
