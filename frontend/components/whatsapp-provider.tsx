'use client';

import { createContext, useContext } from 'react';

const WhatsAppContext = createContext(false);

/** Si de verdad salen mensajes de WhatsApp: sin eso, la app no puede decir "le avisamos". */
export const WhatsAppProvider = WhatsAppContext.Provider;
export const useSendsWhatsApp = () => useContext(WhatsAppContext);
