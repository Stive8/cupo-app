'use server';

import type { Channels } from '@/lib/channels';
import { publicRequest } from '@/lib/server/action';

/**
 * Al correo o al celular. `testCode` solo llega en modo de pruebas, cuando no hay por
 * dónde enviarlo.
 */
export async function sendCode(channel: Channels['codes'], to: string) {
  return publicRequest<{ testCode: string | null }>(
    'POST',
    channel === 'email' ? '/auth/email/code' : '/auth/phone/code',
    channel === 'email' ? { email: to } : { phone: to },
  );
}
