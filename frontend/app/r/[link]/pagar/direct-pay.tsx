'use client';

import { useState } from 'react';
import { Action, Note } from '@/components/kit';
import { notify } from '@/components/panel/use-submit';
import { formatCents, formatPhone } from '@/lib/format';
import type { DirectPayment } from '@/lib/types/api';
import { ReportPayment } from '../report-payment';

/** A dónde pagarle al negocio, con cada dato listo para copiar. */
export function DirectPay({
  link,
  account: { holder, nequi, breb },
  amountCents,
}: {
  link: string;
  account: DirectPayment;
  amountCents: number;
}) {
  return (
    <>
      <div className="rounded-[14px] border px-4">
        {nequi && <Copyable label="Nequi" value={formatPhone(nequi)} />}
        {breb && <Copyable label="Llave Bre-B" value={breb} />}
        <Copyable label="Valor" value={formatCents(amountCents)} copies={`${amountCents / 100}`} />
        <div className="py-3">
          <p className="text-[15px] text-muted-foreground">A nombre de</p>
          <p className="font-semibold">{holder}</p>
        </div>
      </div>
      <p>
        Haz el pago desde la app de tu banco o de Nequi, revisa el nombre antes de enviar y vuelve
        aquí para avisarle al negocio. La plata le llega a él, no a Cupo.
      </p>
      <Note>
        Si se te cierra esta página, vuelve a Cupo: tu reserva sale en la portada con el botón “Ya
        pagué”. Desde otro celular, entra a “Mis reservas”.
      </Note>
      <ReportPayment link={link} />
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
        <p className="text-lg font-bold break-all">{value}</p>
      </div>
      <Action
        variant="link"
        className="shrink-0"
        aria-label={copied ? `${label}: copiado` : `Copiar ${label}`}
        onClick={copy}
      >
        {copied ? 'Copiado' : 'Copiar'}
      </Action>
    </div>
  );
}
