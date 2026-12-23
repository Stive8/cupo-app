import type { Metadata } from 'next';
import Link from 'next/link';
import { actionClass } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { StartSteps } from '@/components/start-steps';
import { Storefront } from '@/components/storefront';
import { OPEN_VERTICALS, VERTICALS } from '@/lib/verticals';

export const metadata: Metadata = {
  title: 'Trae tu negocio | Cupo',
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
      <section className="bg-cupo">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-5 pt-6 pb-10 sm:px-7 sm:py-14 md:grid-cols-2 md:gap-14">
          <div>
            <h1 className="letrero text-[clamp(56px,16vw,92px)] leading-[0.9]">
              Que se sepa que hay cupo
            </h1>
            <p className="mt-4 max-w-lg text-lg leading-snug sm:text-xl">
              Trae tu negocio a Cupo. La gente ve qué horas tienes libres y aparta sola. No
              necesitas manejar reservas desde antes: empiezas aquí, y es gratis.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              <GoLink href="/register" className={actionClass('primary')}>
                Empezar gratis
              </GoLink>
              <GoLink href="/login" className={actionClass('link')}>
                Ya tengo cuenta
              </GoLink>
            </div>
          </div>
          <Example />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-12 sm:px-7">
        <h2 className="letrero-1">¿Cómo atiendes hoy?</h2>
        <div className="mt-6 grid gap-x-10 gap-y-7 md:grid-cols-3">
          {TODAY.map(([title, text]) => (
            <div key={title} className="border-t-4 border-cupo pt-4">
              <h3 className="letrero-2">{title}</h3>
              <p className="mt-2 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-x-14 gap-y-12 px-5 py-14 sm:px-7 md:grid-cols-2">
        <div>
          <h2 className="letrero-1">Para empezar</h2>
          <div className="mt-2">
            <StartSteps level="h3" />
          </div>
        </div>
        <div>
          <h2 className="letrero-1">¿Qué negocios pueden entrar?</h2>
          <p className="mt-5 text-[17px]">Hoy ya puedes abrir:</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {OPEN_VERTICALS.map((vertical) => (
              <li key={vertical} className="letrero-3 rounded-md bg-cupo px-4 py-2.5">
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

/** Cómo se ve un negocio en la portada, con el nombre por poner. */
function Example() {
  return (
    <figure className="rounded-2xl bg-background p-4">
      <Storefront
        business={{ id: 'ejemplo', name: 'Aquí va tu nombre', vertical: 'barbershop' }}
        services={[]}
        className="aspect-16/9 w-full"
      />
      <p className="mt-3 mb-2 font-semibold">Hoy hay cupo</p>
      {/* No son botones: solo muestran cómo se ven las horas. */}
      <div className="flex flex-wrap gap-2">
        {['2 p. m.', '3:30 p. m.', '5 p. m.'].map((hour) => (
          <span
            key={hour}
            className="letrero flex min-h-12 flex-1 items-center justify-center rounded-md bg-cupo px-3 text-[22px] whitespace-nowrap"
          >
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
