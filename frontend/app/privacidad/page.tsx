import type { Metadata } from 'next';
import { ContactDetails } from '@/components/contact-details';
import { InfoList, InfoPage, InfoSection, TextLink } from '@/components/info';
import { getContact, IS_TRIAL, LEGAL_SINCE } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Política de datos personales | Reservanza',
  description: 'Qué datos guarda Reservanza, para qué, quién los ve y cómo pedir que se borren.',
};

export default function PrivacyPage() {
  return (
    <InfoPage
      title="Política de datos personales"
      since={LEGAL_SINCE}
      intro="Qué datos guardamos, para qué, quién los ve y cómo pedir que los corrijamos o los borremos. Sigue la Ley 1581 de 2012 de Colombia."
    >
      <InfoSection title="Quién responde por tus datos">
        <ContactDetails contact={getContact()} />
      </InfoSection>

      <InfoSection title="Qué guardamos">
        <h3 className="font-semibold">Si reservas</h3>
        <InfoList>
          <li>Tu nombre, tu celular y tu correo.</li>
          <li>
            Tus reservas: negocio, cancha o servicio, quién te atiende, día, hora, precio, y si
            encontraste el negocio en la portada o entraste directo a su página.
          </li>
          <li>
            Lo que pasa con cada reserva: quién la hizo, la cambió, la cobró, la canceló o marcó que
            no llegaste, y cuándo.
          </li>
          <li>
            Tus pagos: cuánto, cuándo, en qué estado van y si pagaste en la página, directo al
            negocio, en efectivo o por transferencia. Nunca guardamos números de tarjeta.
          </li>
          <li>Los avisos que te enviamos sobre tus reservas.</li>
        </InfoList>
        <p>
          Si llamaste al negocio y él anotó tu reserva a mano, guardamos el nombre y el celular que
          escribió.
        </p>
        <h3 className="font-semibold">Si tienes un negocio o eres su encargado</h3>
        <InfoList>
          <li>
            Tu nombre, tu correo y, si lo escribes, tu celular. De tu contraseña solo guardamos una
            versión cifrada que no podemos leer.
          </li>
          <li>
            Los datos del negocio: nombre, dirección, celular de contacto, horario, precios, fotos, gastos que anotes,
            personas que invites y, en una barbería, el nombre, los días de descanso y el porcentaje
            que le toca a quienes atienden. También tu plan, desde cuándo y lo que pagues por él.
          </li>
          <li>
            Si recibes el anticipo directo: tu Nequi o tu llave Bre-B y a nombre de quién está la
            cuenta.
          </li>
        </InfoList>
        <h3 className="font-semibold">Datos técnicos</h3>
        <p>
          Usamos tu dirección IP por un momento, para frenar a quien haga demasiados intentos
          seguidos. No la guardamos con tus reservas. No te pedimos la ubicación, el documento ni
          datos sensibles, como los de salud.
        </p>
      </InfoSection>

      <InfoSection title="Para qué los usamos">
        <InfoList>
          <li>Apartar tu hora y que el negocio sepa a nombre de quién está.</li>
          <li>Enviarte la confirmación, los recordatorios y los cambios de tu reserva.</li>
          <li>Registrar pagos y devoluciones.</li>
          <li>Comprobar con un código que un correo es tuyo antes de mostrar sus reservas, o al
            reservar sin anticipo.</li>
          <li>Darle al negocio su agenda, su lista de clientes, sus cuentas, el historial de cada
            reserva para aclarar reclamos, y saber por dónde le llegan.</li>
          <li>Mostrarle al negocio qué clientes suyos no han vuelto hace más de un mes, para que te
            escriba si quiere invitarte a volver. Dile que no lo haga y debe dejar de escribirte.</li>
        </InfoList>
        <p>No vendemos tus datos y Reservanza no te manda publicidad.</p>
      </InfoSection>

      <InfoSection title="Quién los ve">
        <InfoList>
          <li>
            El negocio donde reservas y sus encargados ven tu nombre, tu celular, tu correo y tus reservas en
            ese negocio, no las que hagas en otros.
          </li>
          <li>
            Los demás visitantes solo ven que una hora está ocupada, no quién la tiene. Los datos de
            un negocio publicado, como su nombre, dirección, precios y quiénes atienden, sí los ve todo el mundo. Su celular de contacto y la cuenta donde recibe el anticipo los ve quien reserva ahí.
          </li>
          <li>
            Las empresas que hacen funcionar la página los reciben solo para eso: la que aloja la
            página y la base de datos, Meta para los mensajes de WhatsApp, Brevo o
            Resend para los correos y Wompi para los pagos.
            {IS_TRIAL &&
              ' Mientras estamos en pruebas no hay pagos por la app y a Wompi no le llega nada.'}
          </li>
          <li>Las autoridades, si la ley nos obliga.</li>
        </InfoList>
        <p>
          Algunas de esas empresas pueden tener sus servidores fuera de Colombia. Al darnos tus datos
          autorizas que se guarden allá con estos mismos fines.
        </p>
      </InfoSection>

      <InfoSection id="cookies" title="Cookies">
        <p>
          Solo usamos cookies para que la página funcione. No hay de publicidad ni de estadísticas.
        </p>
        <InfoList>
          <li>
            Tu sesión, después de entrar. Dura 30 días si manejas un negocio y 24 horas si solo
            reservas. Se borra si cierras sesión.
          </li>
          <li>
            Tu última reserva en este navegador, para mostrártela en la portada. Dura 6 meses. La
            borras con “Quitar de aquí” o al cerrar sesión.
          </li>
          <li>Que ya cerraste la ayuda de la primera vez. Dura un año.</li>
        </InfoList>
        <p>
          Mientras tengas la pestaña abierta, tu navegador recuerda qué negocio tocaste en la portada.
          Si estás publicando un negocio, también guarda el borrador para que no lo pierdas.
        </p>
      </InfoSection>

      <InfoSection title="Cuánto tiempo los guardamos">
        <p>
          Mientras sirvan para manejar tus reservas o tu cuenta y para que el negocio lleve sus
          registros. No se borran solos: puedes pedirnos que los borremos cuando quieras. Al cancelar
          una reserva, queda guardada como cancelada.
        </p>
      </InfoSection>

      <InfoSection id="derechos" title="Tus derechos">
        <p>Son gratis y puedes usarlos en cualquier momento:</p>
        <InfoList>
          <li>Saber qué datos tuyos tenemos y para qué los hemos usado.</li>
          <li>Corregirlos o actualizarlos.</li>
          <li>Pedir una prueba de que nos autorizaste a usarlos.</li>
          <li>Retirar esa autorización o pedir que los borremos.</li>
          <li>
            Quejarte ante la Superintendencia de Industria y Comercio, si ya nos escribiste y no lo
            resolvimos.
          </li>
        </InfoList>
        <p>
          Solo podemos negarnos a borrar un dato si la ley o una reserva en curso nos obliga a
          tenerlo. En ese caso te decimos por qué.
        </p>
      </InfoSection>

      <InfoSection title="Cómo pedirlo">
        <p>
          Escríbenos por los canales de <TextLink href="/contacto">Contacto</TextLink>. Dinos tu
          nombre, el celular o correo que usaste y qué necesitas. Podemos pedirte que confirmes que
          ese celular o correo es tuyo, para no entregarle tus datos a otra persona.
        </p>
        <InfoList>
          <li>
            Si quieres saber qué datos tenemos, respondemos en máximo 10 días hábiles. Si no
            alcanzamos, te avisamos y tardamos hasta 5 más.
          </li>
          <li>
            Si quieres corregir, borrar o reclamar, respondemos en máximo 15 días hábiles. Si no
            alcanzamos, te avisamos y tardamos hasta 8 más.
          </li>
        </InfoList>
      </InfoSection>

      <InfoSection title="Menores de edad">
        <p>
          Reservanza es para mayores de edad. Si crees que un menor nos dio sus datos, escríbenos y los
          borramos.
        </p>
      </InfoSection>

      <InfoSection title="Cómo los cuidamos">
        <p>
          Cada negocio entra solo a su propia información, los códigos para entrar vencen a los 10
          minutos y sirven una vez, y el enlace de cada reserva no se puede adivinar. Ningún sistema
          es perfecto: si un problema llega a afectar tus datos, te avisamos.
        </p>
      </InfoSection>

      <InfoSection title="Si cambia esta política">
        <p>
          Publicamos aquí la nueva versión con su fecha. Si cambia quién responde por tus datos o
          para qué los usamos, te avisamos antes y, si hace falta, te pedimos permiso otra vez.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
