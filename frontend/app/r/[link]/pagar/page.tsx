import Link from 'next/link';
import { redirect } from 'next/navigation';
import { WompiCheckoutButton } from '@/components/booking/wompi-checkout-button';
import { Action, actionClass, Note } from '@/components/kit';
import { bookedName } from '@/lib/booking-text';
import { dayKey, formatCents, formatRelativeDay, formatTime, formatTimeRange } from '@/lib/format';
import { apiFetch, ApiError } from '@/lib/server/api';
import { getBookingByLink } from '@/lib/server/bookings';
import { noticeOf } from '@/lib/channels';
import { getChannels } from '@/lib/server/channels';
import type { InitiatePaymentResult } from '@/lib/types/api';
import { simulatePayment } from '../actions';
import { SendReceipt } from '../send-receipt';
import { DirectPay } from './direct-pay';

export default async function PayPage({ params }: { params: Promise<{ link: string }> }) {
  const booking = await getBookingByLink((await params).link);
  const { link } = booking;

  let payment: InitiatePaymentResult;
  try {
    payment = await apiFetch<InitiatePaymentResult>(`/payments/link/${link}`, { method: 'POST' });
  } catch (error) {
    // Ya está pagada, venció o se canceló: la reserva lo explica.
    if (error instanceof ApiError && error.status === 409) redirect(`/r/${link}`);
    throw error;
  }
  const appUrl = process.env.APP_URL ?? 'http://localhost:3001';

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-5 pt-7 pb-10">
      <h1 className="titulo-1">
        Paga {formatCents(payment.amountCents)} para apartar
      </h1>
      <p>
        {booking.businessName}, {bookedName(booking)}. {formatRelativeDay(dayKey(booking.startTime))},{' '}
        {formatTimeRange(booking)}
      </p>
      {!payment.direct && (
        <p>Tienes hasta las {formatTime(booking.expiresAt!)} para pagar y no perder la hora.</p>
      )}
      {payment.direct ? (
        <>
          <DirectPay account={payment.direct} amountCents={payment.amountCents} />
          <SendReceipt booking={booking} notice={noticeOf(await getChannels(), booking)} />
        </>
      ) : payment.simulated ? (
        <>
          <Note>
            <strong className="block">Esto es un ensayo: no se cobra nada.</strong>
            Cuando Reservanza abra, aquí pagarás el anticipo de verdad. Por ahora no te pedimos tarjeta ni
            cuenta: tú decides cómo sale el pago para ver qué pasa.
          </Note>
          <form action={simulatePayment.bind(null, link, 'approved')} className="flex flex-col">
            <Action type="submit">Hacer como si pagara</Action>
          </form>
          <form action={simulatePayment.bind(null, link, 'rejected')} className="flex flex-col">
            <Action type="submit" variant="secondary">
              Hacer como si el banco lo rechazara
            </Action>
          </form>
        </>
      ) : payment.publicKey && payment.reference && payment.integritySignature ? (
        <WompiCheckoutButton
          publicKey={payment.publicKey}
          currency={payment.currency}
          amountInCents={payment.amountCents}
          reference={payment.reference}
          integritySignature={payment.integritySignature}
          redirectUrl={`${appUrl}/r/${link}`}
        />
      ) : (
        <Note>Este negocio todavía no puede recibir pagos por la app.</Note>
      )}
      <Link href={`/r/${link}`} className={actionClass('link', 'self-start')}>
        Ver o cancelar esta reserva
      </Link>
    </div>
  );
}
