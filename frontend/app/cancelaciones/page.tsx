import type { Metadata } from 'next';
import { InfoList, InfoPage, InfoSection, TextLink } from '@/components/info';
import { Note } from '@/components/kit';
import { IS_TRIAL } from '@/lib/server/site';

export const metadata: Metadata = {
  title: 'Cancelaciones y devoluciones | Reservanza',
  description: 'Cuándo te devuelven el anticipo y cómo cambiar o cancelar una reserva.',
};

const CASES = [
  ['Cancelas con más de 24 horas', 'Te devuelven todo el anticipo'],
  ['Cancelas con 24 horas o menos', 'El negocio se queda con el anticipo'],
  ['Cancela el negocio, por lluvia u otra razón', 'Te devuelven todo el anticipo'],
  ['No llegas', 'El negocio se queda con el anticipo'],
  ['La reserva no tenía anticipo', 'Cancelas hasta que empiece, sin costo'],
  ['No pagas a tiempo', 'La hora queda libre y no debes nada'],
  ['Tu pago es rechazado', 'La hora queda libre y no debes nada'],
  ['El negocio dice que no le llegó tu pago', 'La hora queda libre; muéstrale el comprobante'],
  ['Pagaste y el negocio no lo confirmó a tiempo', 'Recuperas la hora si sigue libre, o te devuelven'],
  ['Tu pago entra tarde y la hora ya se ocupó', 'Te devuelven todo el anticipo'],
];

export default function CancellationsPage() {
  return (
    <InfoPage
      title="Cancelaciones y devoluciones"
      intro="Puedes cancelar hasta que empiece tu reserva. Que te devuelvan el anticipo depende de cuánto falte."
    >
      {IS_TRIAL && (
        <Note>
          Reservanza está en pruebas y no cobra nada. El anticipo se lo pagas directo al negocio: es plata
          de verdad y él te la devuelve según estas reglas.
        </Note>
      )}
      <dl className="overflow-hidden rounded-tarjeta border">
        {CASES.map(([when, result]) => (
          <div key={when} className="border-b px-4 py-3 last:border-b-0 sm:grid sm:grid-cols-2 sm:gap-4">
            <dt>{when}</dt>
            <dd className="font-semibold">{result}</dd>
          </div>
        ))}
      </dl>
      <p>
        Lo que se pierde es solo el anticipo. Si cancelas y ya le habías pagado al negocio el resto,
        ese resto te lo devuelven siempre.
      </p>
      <InfoSection title="Cómo cancelar">
        <p>
          Abre tu reserva desde su enlace o entra a <TextLink href="/entrar">Mis reservas</TextLink>{' '}
          con tu celular, y toca “Cancelar la reserva”. Antes de confirmar, la página te dice cuánto
          te devuelven. Si ya pagaste y el negocio no lo ha confirmado, escríbele a él primero.
        </p>
      </InfoSection>
      <InfoSection title="Cómo te llega la devolución">
        <p>
          La hace el negocio directamente, por fuera de Reservanza, y la marca como hecha en su agenda. En
          tu reserva puedes ver si todavía te la debe o si ya la hizo.
        </p>
      </InfoSection>
      <InfoSection title="Cambiar la hora en vez de cancelar">
        <InfoList>
          <li>
            Puedes hacerlo tú hasta 24 horas antes, o hasta que empiece si no pagaste anticipo.
            Después, habla con el negocio.
          </li>
          <li>Tu anticipo pasa a la nueva hora.</li>
          <li>
            En canchas, solo puedes pasar a una del mismo tipo y a una hora que no valga menos de lo
            que ya pagaste. En barberías, sigues con el mismo barbero.
          </li>
          <li>Si la nueva hora vale más, pagas la diferencia al llegar.</li>
        </InfoList>
      </InfoSection>
    </InfoPage>
  );
}
