import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { OwnBooking } from '../types/api';
import { apiFetch, ApiError } from './api';

/** Reserva a la que lleva un enlace privado. */
export const getBookingByLink = cache(async (link: string): Promise<OwnBooking> => {
  try {
    return await apiFetch<OwnBooking>(`/bookings/link/${encodeURIComponent(link)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
});
