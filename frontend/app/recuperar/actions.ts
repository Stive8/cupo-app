'use server';

import { publicRequest } from '@/lib/server/action';

/** `testCode` solo llega en modo de pruebas, cuando no hay correo configurado. */
export async function sendPasswordCode(email: string) {
  return publicRequest<{ testCode: string | null }>('POST', '/auth/password/code', { email });
}
