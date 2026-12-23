'use server';

import { revalidatePath } from 'next/cache';
import { publicRequest, type ActionResult } from '@/lib/server/action';
import { requireRole } from '@/lib/server/session';
import type { BusinessStatus, PremiumKind, PremiumStatus } from '@/lib/types/api';

async function change<T>(
  method: 'POST' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<ActionResult<T>> {
  const { token } = await requireRole('admin');
  const result = await publicRequest<T>(method, path, body, token);
  revalidatePath('/admin');
  return result;
}

export const grantPremium = async (businessId: string, kind: PremiumKind, months: number) =>
  change<PremiumStatus>('POST', `/premium/admin/${businessId}`, { kind, months });

/** Quita lo último que se activó. */
export const undoPremium = async (businessId: string) =>
  change<PremiumStatus>('DELETE', `/premium/admin/${businessId}/last`);

/** Lo aprueba, dice qué le falta o lo suspende. Sin aprobarlo, la razón la ve su dueño. */
export const reviewBusiness = async (id: string, status: BusinessStatus, note?: string) =>
  change<null>('POST', `/businesses/admin/${id}/review`, { status, note });
