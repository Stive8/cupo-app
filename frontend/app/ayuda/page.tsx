import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { InfoPage, InfoSection, TextLink } from '@/components/info';
import { IS_TRIAL } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Ayuda | Reservanza',
  description: 'Respuestas sobre reservar, pagar el anticipo, cambiar la hora y publicar tu negocio.',
};

function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-b">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="text-2xl leading-none text-primary group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="pb-4">{children}</p>
    </details>
  );
}

export default function HelpPage() {
  return (
    <InfoPage
      title="Ayuda"
      intro={
        <>
          Lo que más se pregunta. Si no está aquí, <TextLink href="/contacto">escríbenos</TextLink>.
        </>
      }
    >
      <InfoSection title="Reservar">
        <div className="border-t">
          <Question title="¿Necesito crear una cuenta?">
            No. Reservas con tu nombre, tu celular y tu correo. Solo los negocios crean cuenta con correo y
            contraseña.
          </Question>
          <Question title="¿Cómo sé que el negocio es de verdad?">
            En los que dicen “Negocio revisado”, una persona de nuestro equipo comprobó que
            existen, su dirección y su celular. Si ves algo raro,{' '}
            <TextLink href="/contacto">cuéntanos</TextLink>.
          </Question>
          <Question title="¿Cuánto pago para apartar?">
            Lo decide cada negocio: puede pedir una parte del precio como anticipo, o no pedir nada.
            Antes de reservar ves cuánto pagas ahora y cuánto al llegar.
          </Question>
          <Question title="¿Por qué me piden un código al reservar?">
            Porque ese negocio no pide anticipo. El código llega a tu correo y confirma que la reserva es tuya. Con un mismo correo o celular puedes tener hasta 3 reservas
            próximas sin anticipo en cada negocio.
          </Question>
          <Question title="¿Puedo escoger el barbero?">
            Sí. Al elegir la hora escoges con quién, o “Cualquiera” y te atiende uno que esté libre.
          </Question>
          {IS_TRIAL && (
            <Question title="¿Me van a cobrar de verdad?">
              Reservanza no te cobra. Si el negocio pide anticipo, ves su Nequi o su llave Bre-B y se lo
              pagas a él: es plata de verdad. Si no lo pide, pagas todo al llegar. Nunca te pedimos
              tarjeta ni cuenta bancaria.
            </Question>
          )}
          <Question title="Le pagué directo al negocio, ¿qué sigue?">
            Mándale el comprobante por WhatsApp, con el botón que sale al reservar. En cuanto el
            negocio confirme que le llegó, tu reserva queda aprobada. Mientras tanto te guardamos la
            hora, máximo 12 horas y nunca después de la hora de tu reserva. Si se te cerró la página,
            tu reserva sale en la portada de Reservanza en el mismo navegador, o entra a “Mis reservas”.
          </Question>
          <Question title="¿Cuánto tiempo tengo para pagar?">
            Si le pagas directo al negocio, hazlo apenas reserves: él puede soltar la hora si no ve
            el pago. Si pagas dentro de Reservanza, tienes 15 minutos. Con un mismo correo o celular puedes tener hasta 3 reservas por pagar o por confirmar.
          </Question>
          <Question title="¿Cuánto tiempo puedo reservar, y con cuánta anticipación?">
            En canchas, de 1 a 3 turnos seguidos. En barberías, el tiempo que dura el servicio. En
            ambos, hasta 90 días antes.
          </Question>
          <Question title="¿Por qué el precio cambia según la hora o el día?">
            Algunos negocios cobran distinto de noche, o los sábados, domingos y festivos. El total
            suma el precio de cada turno según la hora en que empieza.
          </Question>
          <Question title="¿Cómo reservo después de medianoche?">
            Si el negocio abre hasta tarde, esas horas salen al final del día en que abrió. La 1 a. m.
            del sábado está en el viernes, y se cobra como noche del viernes.
          </Question>
        </div>
      </InfoSection>
      <InfoSection title="Después de reservar">
        <div className="border-t">
          <Question title="¿Dónde veo mi reserva?">
            En el enlace que te queda al reservar, o en{' '}
            <TextLink href="/entrar">Mis reservas</TextLink>, con tu correo y un código de 6
            dígitos.
          </Question>
          <Question title="No me llega el código, ¿qué hago?">
            Mira en correo no deseado o spam, y revisa que el correo esté bien escrito. Después de
            medio minuto puedes pedir otro. Vence a los 10 minutos y sirve el último que te enviamos.
          </Question>
          <Question title="Reservé antes y mi reserva no sale">
            Las reservas hechas antes de que pidiéramos el correo se abren con su enlace. Si lo
            perdiste, <TextLink href="/contacto">escríbenos</TextLink> o habla con el negocio.
          </Question>
          <Question title="¿Puedo mandarle mi reserva a otra persona?">
            Sí, con el botón de compartir que hay en tu reserva. No le mandes el enlace de tu
            reserva: quien lo tenga puede cambiarla o cancelarla.
          </Question>
          <Question title="¿Puedo cambiar la hora o cancelar?">
            Cambias la hora hasta 24 horas antes, o hasta que empiece si no pagaste anticipo.
            Cancelas siempre hasta que empiece. Mira cuándo te
            devuelven el anticipo en{' '}
            <TextLink href="/cancelaciones">Cancelaciones y devoluciones</TextLink>.
          </Question>
          <Question title="Escribí mal mi celular o mi correo, ¿qué hago?">
            Si pagaste anticipo, abre tu reserva y corrígelo ahí mismo. El enlace cambia y el
            anterior deja de servir. Si reservaste sin anticipo, cancela y reserva de nuevo: no tiene costo.
          </Question>
        </div>
      </InfoSection>
      <InfoSection title="Tengo un negocio">
        <div className="border-t">
          <Question title="¿Me sirve si hoy no manejo reservas?">
            Sí. Pones tu horario y Reservanza te arma la agenda. A quien llega sin avisar lo anotas tú, y
            los demás pueden apartar solos. <TextLink href="/para-negocios">Mira cómo empezar</TextLink>.
          </Question>
          <Question title="¿Por qué revisan mi negocio antes de publicarlo?">
            Para que la gente reserve con confianza. Comprobamos que exista, que quede donde dice y
            que el celular sea suyo. Mientras tanto ya puedes usar tu agenda. Te avisamos al correo
            cuando esté publicado, o si falta algo.
          </Question>
          <Question title="¿Qué negocios pueden entrar?">
            Hoy, canchas y barberías. Siguen maquillaje y veterinarias, y después más tipos de
            negocio.
          </Question>
          <Question title="¿Cuánto cuesta publicar?">
            Es gratis. <TextLink href="/register">Crea la cuenta de tu negocio</TextLink> y agrega
            tus canchas o tus servicios, tu horario y tus precios. Recibir reservas también es gratis,
            sin límite.
          </Question>
          <Question title="¿Qué es Reservanza Premium?">
            Un plan opcional de $19.900 al mes por negocio. Aparta horas fijas cada semana, compara tus
            cuentas mes a mes y las descarga para Excel, y te muestra qué clientes dejaron de venir. Lo
            pruebas 30 días gratis desde Mi negocio, en Tu plan. Si no sigues, vuelves al plan gratis
            sin perder nada.
          </Question>
          <Question title="¿Qué hago si un barbero no puede venir?">
            Toca su nombre en la agenda y cierra ese día. Sus citas siguen en pie: abre cada una para
            pasarla a otro barbero a la misma hora, o para cancelarla.
          </Question>
          <Question title="¿Puedo anotar a quien me llama o llega?">
            Sí. Toca una hora libre en tu agenda y escribe el nombre. Queda confirmada, sin
            anticipo, y nadie más puede reservarla.
          </Question>
          <Question title="¿Cómo le recuerdo a un cliente su reserva?">
            Ábrela en tu agenda y toca “Recordarle por WhatsApp”. Se abre tu WhatsApp con el mensaje
            escrito y lo envías tú, desde tu número.
          </Question>
          <Question title="¿Cómo me llega el anticipo?">
            En Mi negocio, en Anticipo, elige “Anticipo manual” y escribe tu Nequi o tu llave Bre-B.
            Quien reserva te paga directo y te manda el comprobante por WhatsApp. Mira en tu cuenta
            si llegó y responde en la agenda: con “Sí me llegó” la reserva queda aprobada, y con “No
            me llegó” se cancela. Si no respondes en 12 horas, o antes de que empiece, la hora queda
            libre. Si después ves que sí te llegó, respóndelo igual: la reserva se recupera si nadie
            más tomó la hora, y si no, debes devolver el anticipo.
          </Question>
          <Question title="¿Otra persona puede manejar mi agenda?">
            Sí. En Mi negocio invitas a un encargado. Maneja la agenda, los clientes y los datos del
            negocio y confirma los anticipos, pero no ve tus cuentas ni cambia a dónde te pagan.
          </Question>
          <Question title="Olvidé la contraseña de mi negocio">
            <TextLink href="/recuperar">Pide un código</TextLink> con el correo de tu cuenta y
            escribe una contraseña nueva.
          </Question>
          <Question title="Cancelé una reserva pagada, ¿qué sigue?">
            Debes devolver el anticipo completo por el medio que acuerdes con el cliente, y después
            marcar la devolución como hecha.
          </Question>
        </div>
      </InfoSection>
    </InfoPage>
  );
}
