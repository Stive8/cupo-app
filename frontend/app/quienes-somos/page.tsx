import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoList, InfoPage, InfoSection, TextLink } from '@/components/info';
import { actionClass } from '@/components/kit';
import { IS_TRIAL } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Quiénes somos | Reservanza',
  description: 'Reservanza es una página para reservar canchas y barberías en Colombia sin llamar ni crear cuenta.',
};

export default function AboutPage() {
  return (
    <InfoPage
      title="Quiénes somos"
      intro="Reservanza es una página colombiana que muestra qué horas tienen libres los negocios. Quien busca las ve como están en la agenda y aparta la suya en un minuto, y cualquier negocio que atienda gente puede empezar a llenar las que le sobran."
    >
      <InfoSection title="Para quien reserva">
        <InfoList>
          <li>Revisamos a mano que cada negocio nuevo exista antes de publicarlo.</li>
          <li>Ves las horas libres y el precio antes de escribir cualquier dato.</li>
          <li>Reservas con tu nombre, tu celular y tu correo, sin crear cuenta ni contraseña.</li>
          <li>
            Si el negocio pide anticipo, lo pagas al apartar y el resto al llegar. Si no, solo
            confirmas con un código que te llega al correo.
          </li>
        </InfoList>
      </InfoSection>
      <InfoSection title="Para quien tiene un negocio">
        <InfoList>
          <li>
            No tienes que manejar reservas desde antes: sirve si hoy anotas en un cuaderno, por
            WhatsApp o atiendes a quien va llegando.
          </li>
          <li>Las reservas llegan solas a una agenda, y nadie puede apartar la misma hora dos veces.</li>
          <li>Anotas también a quien llama o llega, y ves quién falta por pagar.</li>
          <li>En una barbería, cada barbero tiene su propia agenda.</li>
          <li>Publicar tu negocio es gratis.</li>
        </InfoList>
      </InfoSection>
      <InfoSection title="En qué vamos">
        <p>
          Hoy puedes reservar canchas deportivas y barberías. Siguen maquillaje y
          veterinarias, y después más negocios.
        </p>
        {IS_TRIAL && (
          <p>
            Hoy Reservanza es un proyecto en pruebas y no cobra nada. Si un negocio pide anticipo, se lo
            pagas directo a él y es plata de verdad. Si algo no funciona o no se entiende,{' '}
            <TextLink href="/contacto">cuéntanos</TextLink>.
          </p>
        )}
      </InfoSection>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={actionClass('primary')}>
          Ver negocios
        </Link>
        <Link href="/para-negocios" className={actionClass('secondary')}>
          Traer mi negocio
        </Link>
      </div>
    </InfoPage>
  );
}
