'use server';

import { publicRequest } from '@/lib/server/action';

export async function sendPasswordCode(email: string) {
  return publicRequest<null>('POST', '/auth/password/code', { email });
}
