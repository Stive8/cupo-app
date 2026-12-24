import type { Metadata } from 'next';
import { ContactDetails } from '@/components/contact-details';
import { InfoList, InfoPage, InfoSection, TextLink } from '@/components/info';
import { getContact, IS_TRIAL, LEGAL_SINCE } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Términos de uso | Reservanza',
  description: 'Las reglas para reservar y para publicar tu negocio en Reservanza.',
};

export default function TermsPage() {
  return (
    <InfoPage
      title="Términos de uso"
      since={LEGAL_SINCE}
      intro="Estas son las reglas para usar Reservanza. Al reservar o al crear la cuenta de tu negocio, las aceptas."
    >
      {IS_TRIAL && (
        <InfoSection title="Reservanza está en pruebas">
          <p>
            Reservanza no cobra ni devuelve dinero. Si un negocio pide anticipo, te da su Nequi o su llave
            Bre-B, le pagas a él y ese pago es de verdad. Puede haber
            fallas, y los negocios publicados pueden ser de ejemplo. Antes de ir, confirma
            con el negocio.
          </p>
        </InfoSection>
      )}
      <InfoSection title="Qué hace Reservanza y qué hace el negocio">
        <p>
          Reservanza muestra las horas libres y registra tu reserva. El servicio lo presta el negocio que elegiste:
          él pone los precios, el horario y el anticipo, te atiende y responde por el servicio.
        </p>
      </InfoSection>
      <InfoSection title="Al reservar">
        <InfoList>
          <li>Reserva solo si eres mayor de edad. Si no lo eres, pídele a un adulto que reserve.</li>
          <li>Usa tu nombre, tu propio celular y tu propio correo.</li>
          <li>Ves el precio total y el anticipo antes de confirmar.</li>
          <li>
            Si el negocio pide anticipo, tu hora queda en firme cuando se aprueba el pago. Si no lo
            pide, queda en firme al confirmarla con el código que llega a tu correo.
          </li>
          <li>
            Algunos negocios reciben el anticipo directo en su cuenta. Ese dinero no pasa por Reservanza:
            le mandas el comprobante y él confirma si le llegó. Mientras tanto la hora se guarda
            máximo 12 horas, y nunca después de la hora de la reserva. Si no confirma, queda libre.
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
          <li>Publica solo canchas o servicios que sean tuyos o que tengas permiso de ofrecer. Si
            pones el nombre de quienes atienden, pídeles permiso antes.</li>
          <li>
            Revisamos cada negocio nuevo antes de publicarlo, y otra vez si cambia de nombre, celular
            o dirección. Podemos pedirte datos para comprobar que existe, y suspenderlo si no es
            así. Las reservas que ya tenías siguen en pie.
          </li>
          <li>Mantén al día la dirección, el horario y los precios.</li>
          <li>Respeta las reservas confirmadas y el precio con el que se hicieron.</li>
          <li>Si cancelas una reserva pagada, devuelve el anticipo completo.</li>
          <li>
            Si recibes el anticipo directo, pon una cuenta tuya o que puedas usar, y responde pronto y
            con la verdad si te llegó.
          </li>
          <li>
            Usa los datos de tus clientes solo para atender sus reservas o para invitarlos a volver a
            tu negocio. Si alguien te pide que no le escribas, no lo hagas más. Si anotas a alguien a
            mano, pídele permiso antes.
          </li>
          <li>
            Reservanza Premium es opcional. Al terminar el tiempo que activaste vuelves al plan gratis: no
            se cobra ni se renueva solo, y conservas tus datos y tus reservas.
          </li>
          <li>Respondes por lo que haga tu encargado en la agenda y por quienes atienden.</li>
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
      <InfoSection title="Quién responde por Reservanza">
        <ContactDetails contact={getContact()} />
      </InfoSection>
    </InfoPage>
  );
}
