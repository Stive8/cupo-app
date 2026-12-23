import { actionClass, Note } from '@/components/kit';
import { receiptUrl } from '@/lib/booking-text';
import { formatMoment } from '@/lib/format';
import type { OwnBooking } from '@/lib/types/api';

/** Después de pagarle al negocio: mandarle el comprobante y saber qué sigue. */
export function SendReceipt({
  booking,
  notice,
}: {
  booking: OwnBooking;
  /** Por dónde le avisamos; null si no le llega nada. */
  notice: string | null;
}) {
  const { businessName, expiresAt } = booking;
  const url = receiptUrl(booking);
  return (
    <>
      {url && (
        <a href={url} target="_blank" rel="noreferrer" className={actionClass('primary')}>
          Enviar el comprobante por WhatsApp
        </a>
      )}
      <Note>
        <strong className="block">
          {notice
            ? `En cuanto ${businessName} confirme tu pago, te avisamos ${notice} que tu reserva quedó aprobada.`
            : `En cuanto ${businessName} confirme tu pago, tu reserva queda aprobada. Te puede avisar por WhatsApp, y también lo ves en tu reserva.`}
        </strong>
        {expiresAt &&
          ` Si no la ha confirmado antes del ${formatMoment(expiresAt)}, la hora queda libre.`}
      </Note>
    </>
  );
}
