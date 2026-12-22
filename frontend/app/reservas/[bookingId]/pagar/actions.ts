'use server';

import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/server/session';
import { apiFetch, ApiError } from '@/lib/server/api';

export async function simulatePaymentAction(bookingId: string, outcome: 'approved' | 'rejected') {
  const session = await requireRole('customer');
  try {
    await apiFetch(`/payments/booking/${bookingId}/simulate`, {
      method: 'POST',
      token: session.token,
      body: { outcome },
    });
  } catch (error) {
    // La página de pago vuelve a consultar y muestra el motivo.
    if (error instanceof ApiError) redirect(`/reservas/${bookingId}/pagar`);
    throw error;
  }
  redirect(`/reservas/${bookingId}/estado`);
}
