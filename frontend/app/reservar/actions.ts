'use server';

import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/server/session';
import { apiFetch, ApiError } from '@/lib/server/api';
import type { Booking } from '@/lib/types/api';

export async function createBookingAction(
  businessId: string,
  choice: { serviceId: string; startTime: string; turns: number },
  formData: FormData,
) {
  const session = await requireRole('customer');

  let booking: Booking;
  try {
    booking = await apiFetch<Booking>('/bookings', {
      method: 'POST',
      token: session.token,
      body: { ...choice, notes: formData.get('notes') || undefined },
    });
  } catch (error) {
    if (error instanceof ApiError) {
      const query = new URLSearchParams({
        negocio: businessId,
        cancha: choice.serviceId,
        inicio: choice.startTime,
        turnos: String(choice.turns),
        error: error.message,
      });
      redirect(`/reservar?${query}`);
    }
    throw error;
  }

  redirect(`/reservas/${booking.id}/pagar`);
}
