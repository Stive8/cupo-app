'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/server/session';
import { apiFetch, ApiError } from '@/lib/server/api';

async function postAndRefresh(businessId: string, path: string) {
  const session = await requireRole('business_owner');
  try {
    await apiFetch(path, { method: 'POST', token: session.token });
  } catch (error) {
    if (error instanceof ApiError) {
      redirect(`/panel/${businessId}/reservas?error=${encodeURIComponent(error.message)}`);
    }
    throw error;
  }
  revalidatePath(`/panel/${businessId}`, 'layout');
}

export async function cancelBookingAction(businessId: string, bookingId: string) {
  await postAndRefresh(businessId, `/bookings/${bookingId}/cancel-by-business`);
}

export async function markRefundedAction(businessId: string, bookingId: string) {
  await postAndRefresh(businessId, `/payments/booking/${bookingId}/refunded`);
}
