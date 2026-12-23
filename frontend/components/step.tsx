import { ViewTransition, type ReactNode } from 'react';

const WAYS = { seguir: 'seguir', volver: 'volver', default: 'none' };

/**
 * Una pantalla de un recorrido: entra y sale según se siga o se vuelva. Con `key` si comparte
 * página con otra; sin ella, React cree que es la misma y no se mueve.
 */
export function Step({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={WAYS} exit={WAYS} default="none">
      {children}
    </ViewTransition>
  );
}
