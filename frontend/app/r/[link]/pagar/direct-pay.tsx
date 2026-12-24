'use client';

import { useState } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { Action } from '@/components/kit';
import { notify } from '@/components/panel/use-submit';
import { formatCents, formatPhone } from '@/lib/format';
import type { DirectPayment } from '@/lib/types/api';

/** A dónde pagarle al negocio, con cada dato listo para copiar. */
export function DirectPay({
  account: { holder, nequi, breb },
  amountCents,
}: {
  account: DirectPayment;
  amountCents: number;
}) {
  return (
    <>
      <div className="rounded-tarjeta bg-muted px-4.5">
        {nequi && <Copyable label="Nequi" value={formatPhone(nequi)} />}
        {breb && <Copyable label="Llave Bre-B" value={breb} />}
        <Copyable label="Valor" value={formatCents(amountCents)} copies={`${amountCents / 100}`} />
        <div className="py-3">
          <p className="text-[15px] text-muted-foreground">A nombre de</p>
          <p className="font-semibold">{holder}</p>
        </div>
      </div>
      <p>
        Paga desde la app de tu banco o de Nequi y revisa el nombre antes de enviar. La plata le
        llega al negocio, no a Reservanza. Después mándale el comprobante.
      </p>
    </>
  );
}

function Copyable({
  label,
  value,
  copies = value.replace(/\s/g, ''),
}: {
  label: string;
  value: string;
  /** Lo que queda en el portapapeles, sin espacios ni signos. */
  copies?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(copies);
      setCopied(true);
    } catch {
      notify('No se pudo copiar. Escríbelo a mano');
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 border-b py-3">
      <div className="min-w-0">
        <p className="text-[15px] text-muted-foreground">{label}</p>
        <p className="titulo text-[21px] leading-tight tracking-[-0.02em] break-all">{value}</p>
      </div>
      <Action
        variant="secondary"
        className="min-h-11 shrink-0 gap-2 px-3.5"
        aria-label={copied ? `${label}: copiado` : `Copiar ${label}`}
        onClick={copy}
      >
        {copied ? (
          <CheckIcon className="size-4.5" aria-hidden="true" />
        ) : (
          <CopyIcon className="size-4.5" aria-hidden="true" />
        )}
        {copied ? 'Copiado' : 'Copiar'}
      </Action>
    </div>
  );
}
