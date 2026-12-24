'use client';

import { createContext, useContext } from 'react';
import type { Channels } from '@/lib/channels';

const ChannelsContext = createContext<Channels>({ whatsapp: false, email: false, codes: 'email' });

/** Por dónde salen mensajes de verdad: sin eso, la app no puede decir "le avisamos". */
export const ChannelsProvider = ChannelsContext.Provider;
export const useChannels = () => useContext(ChannelsContext);
