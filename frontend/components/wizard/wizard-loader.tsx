'use client';

import dynamic from 'next/dynamic';

/** El borrador vive en el navegador, así que el registro no se pinta en el servidor. */
export const WizardLoader = dynamic(() => import('./wizard').then((module) => module.Wizard), {
  ssr: false,
});
