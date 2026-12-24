import Link from 'next/link';
import { actionClass } from '@/components/kit';
import { Browse } from '@/components/marketplace/browse';
import { Guide } from '@/components/guide';
import { LastBooking } from '@/components/marketplace/last-booking';
import { isUpcoming } from '@/lib/booking-text';
import { isGuideHidden } from '@/lib/server/guides';
import { getLastBooking } from '@/lib/server/last-booking';
import { getSession } from '@/lib/server/session';
import { apiFetch } from '@/lib/server/api';
import type { BusinessWithServices, NextFree } from '@/lib/types/api';
import { hideBookingGuide } from './actions';

const HOW_TO_BOOK = [
  { title: 'Toca una hora libre', text: 'Son las de color ámbar. Para ver más horas, abre el negocio.' },
  { title: 'Deja tu nombre, celular y correo', text: 'No creas cuenta ni contraseña.' },
  {
    title: 'Guarda tu reserva',
    text: 'Desde ella cambias la hora, cancelas o la compartes.',
  },
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ ciudad?: string; tipo?: string }>;
}) {
  const [search, session, businesses, nextFree, last, guideHidden] = await Promise.all([
    searchParams,
    getSession(),
    apiFetch<BusinessWithServices[]>('/businesses'),
    apiFetch<NextFree[]>('/agenda/next'),
    getLastBooking(),
    isGuideHidden('reservar'),
  ]);
  const isCustomer = !session || session.role === 'customer';
  // La que ya pasó sirve para volver, si el negocio sigue publicado. Una cancelada o vencida, no.
  const isUseful =
    last &&
    (isUpcoming(last) ||
      ((last.status === 'confirmed' || last.status === 'completed') &&
        businesses.some(({ id }) => id === last.businessId)));

  return (
    <>
      <Browse businesses={businesses} nextFree={nextFree} search={search}>
        {isCustomer && isUseful && <LastBooking booking={last} />}
        {isCustomer && !last && !guideHidden && (
          <Guide title="Así se reserva" steps={HOW_TO_BOOK} onHide={hideBookingGuide} />
        )}
      </Browse>

      {isCustomer && (
        <section className="mt-16 bg-foreground text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-5 py-9 sm:px-7">
            <div className="max-w-2xl">
              <h2 className="titulo-1">
                <span className="block">¿Tienes un negocio?</span> Que se vean tus horas libres
              </h2>
              <p className="mt-1.5 text-pretty text-on-primary-muted">
                Aunque hoy anotes en un cuaderno, por WhatsApp o atiendas a quien va llegando.
                Empezar es gratis.
              </p>
            </div>
            <Link
              href="/para-negocios"
              className={actionClass('primary', 'bg-cupo text-foreground hover:bg-cupo-hover')}
            >
              Traer mi negocio
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
