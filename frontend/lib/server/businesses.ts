import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { apiFetch } from './api';
import { byName } from '../courts';
import type { Business, ManagedBusiness, Service } from '../types/api';

export const listManagedBusinesses = cache((token: string): Promise<ManagedBusiness[]> => {
  return apiFetch<ManagedBusiness[]>('/businesses/me', { token });
});

export async function getManagedBusiness(
  token: string,
  businessId: string,
): Promise<ManagedBusiness> {
  const businesses = await listManagedBusinesses(token);
  const business = businesses.find((b) => b.id === businessId);
  if (!business) notFound();
  return business;
}

export async function listCourts(businessId: string): Promise<Service[]> {
  const services = await apiFetch<Service[]>(`/services/business/${businessId}`);
  return services.sort(byName);
}

/** Si a este negocio se le paga el anticipo directo. Si ya no está publicado, no. */
export const takesDirectPayment = (businessId: string): Promise<boolean> =>
  apiFetch<Business>(`/businesses/${businessId}`).then(
    ({ hasDirectPayment }) => hasDirectPayment,
    () => false,
  );
