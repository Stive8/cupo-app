'use client';

import { Action } from '@/components/kit';
import { cn } from '@/lib/utils';
import { notify } from './use-submit';

/** Manda la página del negocio por WhatsApp, o la copia para ponerla en redes. */
export function ShareBusiness({
  business,
  className,
}: {
  business: { id: string; name: string };
  className?: string;
}) {
  const link = () => `${window.location.origin}/negocios/${business.id}`;

  function send() {
    const text = `Mira qué horas hay libres en ${business.name} y aparta aquí: ${link()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      notify('Enlace copiado');
    } catch {
      // Sin permiso para copiar, queda el envío por WhatsApp.
      notify('No se pudo copiar. Envíalo por WhatsApp');
    }
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-x-4', className)}>
      <Action variant="link" className="min-h-11" onClick={send}>
        Enviar por WhatsApp
      </Action>
      <Action variant="link" className="min-h-11" onClick={copy}>
        Copiar enlace
      </Action>
    </div>
  );
}
