import type { Metadata } from 'next';
import { ContactDetails } from '@/components/contact-details';
import { InfoList, InfoPage, InfoSection, TextLink } from '@/components/info';
import { getContact } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Contacto | Reservanza',
  description: 'Cómo escribirle a Reservanza y qué puedes resolver sin esperar respuesta.',
};

export default function ContactPage() {
  return (
    <InfoPage
      title="Contacto"
      intro="Escríbenos si algo falla en la página, si tienes una duda o si quieres que corrijamos o borremos tus datos."
    >
      <ContactDetails contact={getContact()} />
      <InfoSection title="Resuélvelo ya, sin escribirnos">
        <InfoList>
          <li>
            Ver, cambiar o cancelar una reserva: ábrela desde su enlace o entra a{' '}
            <TextLink href="/entrar">Mis reservas</TextLink> con tu correo.
          </li>
          <li>
            Saber si te devuelven el anticipo: está en{' '}
            <TextLink href="/cancelaciones">Cancelaciones y devoluciones</TextLink>.
          </li>
          <li>
            Dudas de cómo funciona: mira la <TextLink href="/ayuda">Ayuda</TextLink>.
          </li>
        </InfoList>
      </InfoSection>
      <InfoSection title="Si nos escribes por una reserva">
        <p>
          Dinos el nombre del negocio, el día, la hora y el correo o el celular con el que reservaste. No nos
          mandes el enlace de tu reserva ni el código para entrar: con ellos cualquiera podría
          cambiarla.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
