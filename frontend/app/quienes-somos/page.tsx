import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoList, InfoPage, InfoSection, TextLink } from '@/components/info';
import { actionClass } from '@/components/kit';
import { IS_TRIAL } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Quiénes somos | Cupo',
  description: 'Cupo es una página para reservar canchas en Colombia sin llamar ni crear cuenta.',
};

export default function AboutPage() {
  return (
    <InfoPage
      title="Quiénes somos"
      intro="Cupo es una página colombiana para reservar canchas. Muestra qué horas están libres de verdad y te deja apartar la tuya en un minuto."
    >
      <InfoSection title="Para quien juega">
        <InfoList>
          <li>Ves las horas libres y el precio antes de escribir cualquier dato.</li>
          <li>Reservas con tu nombre y tu celular, sin crear cuenta ni contraseña.</li>
          <li>Pagas un anticipo para apartar y el resto al llegar.</li>
        </InfoList>
      </InfoSection>
      <InfoSection title="Para quien tiene canchas">
        <InfoList>
          <li>Las reservas llegan solas a una agenda, y nadie puede apartar la misma hora dos veces.</li>
          <li>Anotas también a quien llama o llega, y ves quién falta por pagar.</li>
          <li>Publicar tus canchas es gratis.</li>
        </InfoList>
      </InfoSection>
      <InfoSection title="En qué vamos">
        <p>
          Empezamos por las canchas deportivas. Más adelante queremos llegar a otros negocios que
          trabajan con turnos, como las barberías.
        </p>
        {IS_TRIAL && (
          <p>
            Hoy Cupo es un proyecto en pruebas. Los pagos son simulados, así que puedes probarlo
            todo sin gastar nada. Si algo no funciona o no se entiende,{' '}
            <TextLink href="/contacto">cuéntanos</TextLink>.
          </p>
        )}
      </InfoSection>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={actionClass('primary')}>
          Buscar canchas
        </Link>
        <Link href="/register" className={actionClass('secondary')}>
          Publicar mis canchas
        </Link>
      </div>
    </InfoPage>
  );
}
