import 'server-only';
import { cache } from 'react';
import type { Channels } from '../channels';
import { apiFetch } from './api';

/**
 * Si no se sabe, es mejor no prometer un mensaje que tal vez no llegue. Un backend que
 * todavía no dice por dónde van los códigos solo conoce los del celular.
 */
export const getChannels = cache(async (): Promise<Channels> => {
  const channels = await apiFetch<Partial<Channels>>('/notifications/channels').catch(() => null);
  return {
    whatsapp: channels?.whatsapp ?? false,
    email: channels?.email ?? false,
    codes: channels ? (channels.codes ?? 'whatsapp') : 'email',
  };
});
