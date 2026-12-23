'use server';

import { publicRequest } from '@/lib/server/action';

/** `testCode` solo llega en modo de pruebas, cuando no hay WhatsApp configurado. */
export async function sendCode(phone: string) {
  return publicRequest<{ testCode: string | null }>('POST', '/auth/phone/code', { phone });
}
