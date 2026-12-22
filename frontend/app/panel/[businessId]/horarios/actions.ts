'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/server/session';
import { apiFetch, ApiError } from '@/lib/server/api';
import { parseLocalDateTime } from '@/lib/format';
import type { AvailabilitySlot, Service } from '@/lib/types/api';

function redirectWithError(businessId: string, message: string): never {
  redirect(`/panel/${businessId}/horarios?error=${encodeURIComponent(message)}`);
}

export async function createSlotAction(businessId: string, formData: FormData) {
  const session = await requireRole('business_owner');
  const serviceId = String(formData.get('serviceId'));
  const start = parseLocalDateTime(String(formData.get('startTime')));
  if (Number.isNaN(start.getTime())) redirectWithError(businessId, 'La hora de inicio no es válida');

  try {
    const services = await apiFetch<Service[]>(`/services/business/${businessId}`);
    const service = services.find((s) => s.id === serviceId);
    if (!service) redirectWithError(businessId, 'Elige un servicio');

    await apiFetch<AvailabilitySlot>('/slots', {
      method: 'POST',
      token: session.token,
      body: {
        businessId,
        serviceId,
        startTime: start.toISOString(),
        endTime: new Date(start.getTime() + service.durationMinutes * 60_000).toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof ApiError) redirectWithError(businessId, error.message);
    throw error;
  }

  revalidatePath(`/panel/${businessId}/horarios`);
  redirect(`/panel/${businessId}/horarios`);
}

export async function createSlotsBulkAction(businessId: string, formData: FormData) {
  const session = await requireRole('business_owner');

  let result: { created: number; skipped: number };
  try {
    result = await apiFetch('/slots/bulk', {
      method: 'POST',
      token: session.token,
      body: {
        businessId,
        serviceId: formData.get('serviceId'),
        fromDate: formData.get('fromDate'),
        toDate: formData.get('toDate'),
        weekdays: formData.getAll('weekdays').map(Number),
        openTime: formData.get('openTime'),
        closeTime: formData.get('closeTime'),
      },
    });
  } catch (error) {
    if (error instanceof ApiError) redirectWithError(businessId, error.message);
    throw error;
  }

  revalidatePath(`/panel/${businessId}/horarios`);
  redirect(`/panel/${businessId}/horarios?created=${result.created}&skipped=${result.skipped}`);
}

export async function blockSlotAction(businessId: string, slotId: string) {
  const session = await requireRole('business_owner');
  try {
    await apiFetch(`/slots/${slotId}/block`, { method: 'POST', token: session.token });
  } catch (error) {
    if (error instanceof ApiError) redirectWithError(businessId, error.message);
    throw error;
  }
  revalidatePath(`/panel/${businessId}/horarios`);
}

export async function unblockSlotAction(businessId: string, slotId: string) {
  const session = await requireRole('business_owner');
  try {
    await apiFetch(`/slots/${slotId}/unblock`, { method: 'POST', token: session.token });
  } catch (error) {
    if (error instanceof ApiError) redirectWithError(businessId, error.message);
    throw error;
  }
  revalidatePath(`/panel/${businessId}/horarios`);
}

export async function deleteSlotAction(businessId: string, slotId: string) {
  const session = await requireRole('business_owner');
  try {
    await apiFetch(`/slots/${slotId}`, { method: 'DELETE', token: session.token });
  } catch (error) {
    if (error instanceof ApiError) redirectWithError(businessId, error.message);
    throw error;
  }
  revalidatePath(`/panel/${businessId}/horarios`);
}
