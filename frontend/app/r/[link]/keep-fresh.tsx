'use client';

import { useAutoRefresh } from '@/components/panel/use-auto-refresh';

/** Mira cada minuto si el negocio ya respondió, solo mientras la página está a la vista. */
export function KeepFresh() {
  useAutoRefresh();
  return null;
}
