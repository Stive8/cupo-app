import type { Metadata } from 'next';
import { ContactDetails } from '@/components/contact-details';
import { InfoList, InfoPage, InfoSection, TextLink } from '@/components/info';
import { getContact, IS_TRIAL, LEGAL_SINCE } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Términos de uso | Cupo',
  description: 'Las reglas para reservar y para publicar canchas en Cupo.',
};

export default function TermsPage() {
  return (
    <InfoPage
      title="Términos de uso"
      since={LEGAL_SINCE}
      intro="Estas son las reglas para usar Cupo. Al reservar o al crear la cuenta de tu negocio, las aceptas."
    >
      {IS_TRIAL && (
        <InfoSection title="Cupo está en pruebas">
          <p>
            Los pagos son simulados: no se cobra ni se devuelve dinero por la página. Puede haber
            fallas, y los negocios publicados pueden ser de ejemplo. Antes de ir a jugar, confirma
            con el negocio.
          </p>
        </InfoSection>
      )}
      <InfoSection title="Qué hace Cupo y qué hace el negocio">
        <p>
          Cupo muestra las horas libres y registra tu reserva. La cancha es del negocio que elegiste:
          él pone los precios, el horario y el anticipo, te atiende y responde por el servicio.
        </p>
      </InfoSection>
      <InfoSection title="Al reservar">
        <InfoList>
          <li>Reserva solo si eres mayor de edad. Si no lo eres, pídele a un adulto que reserve.</li>
          <li>Usa tu nombre y tu propio celular.</li>
          <li>Ves el precio total y el anticipo antes de confirmar.</li>
          <li>
            Tu hora queda en firme cuando se aprueba el anticipo. Tienes 15 minutos para pagarlo; si
            no, la reserva vence.
          </li>
          <li>Lo que falta se paga en el sitio, directamente al negocio.</li>
          <li>
            Cuida el enlace de tu reserva. Quien lo tenga puede verla, cambiarla o cancelarla.
          </li>
        </InfoList>
      </InfoSection>
      <InfoSection title="Cambios, cancelaciones y devoluciones">
        <p>
          Las reglas completas están en{' '}
          <TextLink href="/cancelaciones">Cancelaciones y devoluciones</TextLink> y hacen parte de
          estos términos. No te quitan los derechos que la ley colombiana les da a los
          consumidores.
        </p>
      </InfoSection>
      <InfoSection title="Si tienes un negocio">
        <InfoList>
          <li>Publica solo canchas que sean tuyas o que tengas permiso de ofrecer.</li>
          <li>Mantén al día la dirección, el horario y los precios.</li>
          <li>Respeta las reservas confirmadas y el precio con el que se hicieron.</li>
          <li>Si cancelas una reserva pagada, devuelve el anticipo completo.</li>
          <li>
            Usa los datos de tus clientes solo para atender sus reservas. Si anotas a alguien a mano,
            pídele permiso antes.
          </li>
          <li>Respondes por lo que haga tu encargado en la agenda.</li>
          <li>Sube solo fotos que puedas usar.</li>
        </InfoList>
      </InfoSection>
      <InfoSection title="Lo que no se puede hacer">
        <p>
          Reservar con datos de otra persona, apartar horas sin intención de usarlas, intentar entrar
          a reservas o cuentas ajenas, o dañar el servicio. Si pasa, podemos cancelar la reserva o
          suspender el negocio.
        </p>
      </InfoSection>
      <InfoSection title="Tus datos">
        <p>
          Los usamos como explica la <TextLink href="/privacidad">política de datos</TextLink>.
        </p>
      </InfoSection>
      <InfoSection title="Cambios y ley aplicable">
        <p>
          Si cambiamos estos términos, publicamos aquí la nueva versión con su fecha. A una reserva
          ya hecha le aplican los términos que había cuando la hiciste. Rigen las leyes de Colombia.
        </p>
      </InfoSection>
      <InfoSection title="Quién responde por Cupo">
        <ContactDetails contact={getContact()} />
      </InfoSection>
    </InfoPage>
  );
}
