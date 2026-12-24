import type { Metadata } from 'next';
import Link from 'next/link';
import { actionClass } from '@/components/kit';
import { DayStrip } from '@/components/marketplace/day-strip';
import { GoLink } from '@/components/nav/going';
import { StartSteps } from '@/components/start-steps';
import type { DayOutline } from '@/lib/types/api';
import { OPEN_VERTICALS, VERTICALS } from '@/lib/verticals';

export const metadata: Metadata = {
  title: 'Trae tu negocio | Reservanza',
  description:
    'Empieza gratis, aunque hoy anotes en un cuaderno, por WhatsApp o atiendas a quien va llegando.',
};

const TODAY = [
  [
    'Anoto en un cuaderno',
    'Anotas igual, pero en tu celular: tocas la hora libre y escribes el nombre. Nadie más puede tomar esa hora.',
  ],
  [
    'Me escriben por WhatsApp',
    'Mandas el enlace de tu negocio. Cada quien mira qué hay libre y aparta, sin que tengas que contestar.',
  ],
  [
    'Atiendo a quien va llegando',
    'Lo sigues haciendo. Además, quien no sabe si hay espacio lo ve antes de salir de la casa.',
  ],
];

export default function ForBusinessesPage() {
  return (
    <>
      <section className="bg-primary text-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-5 pt-6 pb-10 sm:px-7 sm:py-14 md:grid-cols-2 md:gap-14">
          <div>
            <h1 className="titulo text-[clamp(38px,11vw,68px)] leading-[1.05] tracking-[-0.045em]">
              Que se vean tus horas libres
            </h1>
            <p className="mt-4 max-w-lg text-lg leading-snug text-on-primary-muted sm:text-xl">
              Trae tu negocio a Reservanza. La gente ve qué horas tienes libres y aparta sola. No
              necesitas manejar reservas desde antes: empiezas aquí, y es gratis.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              <GoLink
                href="/register"
                className={actionClass('primary', 'bg-cupo text-foreground hover:bg-cupo-hover')}
              >
                Empezar gratis
              </GoLink>
              <GoLink href="/login" className={actionClass('link', 'text-white')}>
                Ya tengo cuenta
              </GoLink>
            </div>
          </div>
          <Example />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-12 sm:px-7">
        <h2 className="titulo-1">¿Cómo atiendes hoy?</h2>
        <div className="mt-6 grid gap-x-10 gap-y-7 md:grid-cols-3">
          {TODAY.map(([title, text]) => (
            <div key={title} className="border-t-4 border-cupo pt-4">
              <h3 className="titulo-2">{title}</h3>
              <p className="mt-2 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-x-14 gap-y-12 px-5 py-14 sm:px-7 md:grid-cols-2">
        <div>
          <h2 className="titulo-1">Para empezar</h2>
          <div className="mt-2">
            <StartSteps level="h3" />
          </div>
        </div>
        <div>
          <h2 className="titulo-1">¿Qué negocios pueden entrar?</h2>
          <p className="mt-5 text-[17px]">Hoy ya puedes abrir:</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {OPEN_VERTICALS.map((vertical) => (
              <li key={vertical} className="titulo-3 rounded-hora bg-cupo px-4 py-2.5">
                {VERTICALS[vertical].plural}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[17px]">
            Siguen maquillaje y veterinarias, y después más tipos de negocio.
          </p>
          <Link href="/register" className={actionClass('primary', 'mt-7')}>
            Empezar gratis
          </Link>
        </div>
      </section>
    </>
  );
}

const EXAMPLE_DAY: DayOutline = {
  startTime: '2026-01-05T14:00:00.000Z',
  hours: 'busy busy free busy busy free free busy free busy busy'.split(' ') as DayOutline['hours'],
};

/** Cómo se ve un negocio en la portada, con el nombre por poner. */
function Example() {
  return (
    <figure className="rounded-tarjeta bg-background p-5 text-foreground">
      <p className="titulo text-xl leading-tight tracking-[-0.02em]">Aquí va tu nombre</p>
      <p className="mt-1 mb-3 text-muted-foreground">Tu ciudad. Barbería</p>
      <p className="mb-2 font-semibold">Hoy hay espacio para corte</p>
      <DayStrip day={EXAMPLE_DAY} />
      {/* No son botones: solo muestran cómo se ven las horas. */}
      <div className="mt-3 flex gap-1.5">
        {['11 a. m.', '2 p. m.', '3 p. m.'].map((hour) => (
          <span key={hour} className="hora pointer-events-none flex-1">
            {hour}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 text-[15px] text-muted-foreground">
        Ejemplo de cómo te ven en la portada
      </figcaption>
    </figure>
  );
}
