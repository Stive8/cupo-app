import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ContactDetails } from '@/components/contact-details';
import { actionClass, SectionTitle } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { StartTrial } from '@/components/panel/start-trial';
import { formatCents, formatDate } from '@/lib/format';
import { PREMIUM_KINDS } from '@/lib/premium';
import { apiFetch } from '@/lib/server/api';
import { getManagedBusiness } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';
import { getContact, IS_TRIAL } from '@/lib/server/site';
import { hasStaff } from '@/lib/verticals';
import type { PremiumStatus } from '@/lib/types/api';

export const metadata: Metadata = { title: 'Reservanza Premium | Reservanza' };

export default async function PremiumPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);
  if (!business.isOwner) redirect(`/panel/${businessId}`);
  const plan = await apiFetch<PremiumStatus>(`/premium/business/${businessId}`, { token });
  const isBarbershop = hasStaff(business);
  const base = `/panel/${businessId}`;

  const benefits = [
    {
      title: 'Horas fijas',
      text: isBarbershop
        ? 'El cliente de todos los viernes queda apartado por 4, 8 o 12 semanas, sin anotarlo una por una.'
        : 'El grupo de todos los jueves queda apartado por 4, 8 o 12 semanas, sin anotarlo una por una.',
      use: 'Toca una reserva en la agenda y elige “Repetir cada semana”.',
      href: base,
      go: 'Ir a la agenda',
    },
    {
      title: 'Cuentas completas',
      text: isBarbershop
        ? 'Compara un mes con otro, mira cuánto le toca a cada barbero y descarga todo para Excel.'
        : 'Compara un mes con otro, mira cuánto deja cada cancha y descarga todo para Excel.',
      use: 'En Cuentas, toca “Comparar meses y descargar”.',
      href: `${base}/cuentas/mes`,
      go: 'Ver el mes',
    },
    {
      title: 'Clientes que dejaron de venir',
      text: 'Mira quién venía seguido y lleva más de un mes sin volver, y escríbele con el mensaje ya listo.',
      use: 'En Clientes, toca “Dejaron de venir”.',
      href: `${base}/clientes`,
      go: 'Ir a Clientes',
    },
  ];

  return (
    <>
      <div className="max-w-[680px]">
        <h1 className="titulo-1">Reservanza Premium</h1>
        {plan.until ? (
          <p className="mt-2 text-[17px]">
            {PREMIUM_KINDS[plan.kind!].status} hasta el <strong>{formatDate(plan.until)}</strong>.
          </p>
        ) : (
          <>
            <p className="mt-2 text-[17px]">
              Menos trabajo a mano, por <strong>{formatCents(plan.priceCents)} al mes</strong>.
              Recibir reservas sigue siendo gratis y sin límite, lo tengas o no.
            </p>
            {plan.canTry && <StartTrial businessId={businessId} days={plan.trialDays} />}
          </>
        )}
      </div>

      <div className="grid gap-x-10 gap-y-7 md:grid-cols-3">
        {benefits.map(({ title, text, use, href, go }) => (
          <section key={title} className="border-t-4 border-primary pt-4">
            <h2 className="titulo-2">{title}</h2>
            <p className="mt-2">{text}</p>
            {plan.until && (
              <>
                <p className="mt-2 text-muted-foreground">{use}</p>
                <GoLink href={href} className={actionClass('link', '-ml-1')}>
                  {go}
                </GoLink>
              </>
            )}
          </section>
        ))}
      </div>

      {!plan.canTry && (
        <section className="mt-3 flex max-w-[680px] flex-col gap-3">
          <SectionTitle>{plan.until ? 'Para seguir después' : 'Para activarlo'}</SectionTitle>
          <p>
            {IS_TRIAL
              ? 'Reservanza está en pruebas y todavía no recibe pagos. '
              : `Cuesta ${formatCents(plan.priceCents)} al mes. `}
            Escríbenos y lo activamos.
          </p>
          <ContactDetails contact={getContact()} />
        </section>
      )}
      <section className="mt-3 max-w-[680px]">
        <SectionTitle>Si no sigues</SectionTitle>
        <p className="pt-2.5">
          Vuelves al plan gratis. Conservas tus reservas, también las de horas fijas, tus clientes y
          tus cuentas, y sigues recibiendo reservas. No se cobra nada solo.
        </p>
      </section>
    </>
  );
}
