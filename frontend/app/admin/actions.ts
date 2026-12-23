'use server';

import { revalidatePath } from 'next/cache';
import { publicRequest, type ActionResult } from '@/lib/server/action';
import { requireRole } from '@/lib/server/session';
import type { PremiumKind, PremiumStatus } from '@/lib/types/api';

async function change(
  method: 'POST' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<ActionResult<PremiumStatus>> {
  const { token } = await requireRole('admin');
  const result = await publicRequest<PremiumStatus>(method, `/premium/admin/${path}`, body, token);
  revalidatePath('/admin');
  return result;
}

export const grantPremium = async (businessId: string, kind: PremiumKind, months: number) =>
  change('POST', businessId, { kind, months });

/** Quita lo último que se activó. */
export const undoPremium = async (businessId: string) => change('DELETE', `${businessId}/last`);
