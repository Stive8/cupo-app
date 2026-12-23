'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import type { ActionResult } from '@/lib/server/action';

const UNDO_MS = 7000;

/** Ejecuta una acción del panel y guarda el error para mostrarlo junto al botón. */
export function useSubmit() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');

  function submit<T>(action: () => Promise<ActionResult<T>>, onDone: (data: T) => void) {
    setError('');
    startTransition(async () => {
      const result = await action().catch(() => null);
      if (result?.ok) onDone(result.data);
      else setError(result?.error ?? 'No hay conexión. Revisa tu internet y vuelve a intentar.');
    });
  }

  return { pending, error, setError, submit };
}

/** Confirma lo que se hizo y, si se puede, deja deshacerlo unos segundos. */
export function notify(message: string, undo?: () => Promise<ActionResult>) {
  toast(message, {
    duration: undo ? UNDO_MS : undefined,
    action: undo && {
      label: 'Deshacer',
      onClick: async () => {
        const result = await undo().catch(() => null);
        if (!result?.ok) toast.error(result?.error ?? 'No se pudo deshacer');
      },
    },
  });
}
