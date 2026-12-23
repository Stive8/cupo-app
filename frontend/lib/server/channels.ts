import 'server-only';
import { cache } from 'react';
import { apiFetch } from './api';

/** Si no se sabe, es mejor no prometer un mensaje que tal vez no llegue. */
export const sendsWhatsApp = cache(async (): Promise<boolean> => {
  const channels = await apiFetch<{ whatsapp: boolean }>('/notifications/channels').catch(
    () => null,
  );
  return channels?.whatsapp ?? false;
});
