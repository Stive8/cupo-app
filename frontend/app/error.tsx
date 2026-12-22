'use client';

import { Button } from '@/components/ui/button';

export default function ErrorPage({
  unstable_retry: retry,
}: {
  error: Error;
  unstable_retry: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <h1 className="font-heading text-2xl font-semibold">Algo salió mal</h1>
      <p className="my-4 text-muted-foreground">
        No pudimos cargar esta página. Intenta de nuevo en un momento.
      </p>
      <Button onClick={() => retry()}>Reintentar</Button>
    </div>
  );
}
