'use client';

import { useState, type FormEvent } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { setStaffShare } from '@/app/panel/actions';
import { Action, actionClass, ErrorText, SectionTitle, TextField } from '@/components/kit';
import { GoLink } from '@/components/nav/going';
import { Sheet } from '@/components/sheet';
import { addMonths, formatCents, formatMonth, formatMonthYear, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MonthReport as Report, PlaceReport } from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

const ROUND =
  'grid size-11 place-items-center rounded-full border border-input outline-none hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/40';

const nameOf = (month: string) => formatMonth(`${month}-01`);

/** Las cuentas de un mes al lado de las del anterior. */
export function MonthReport({
  businessId,
  report,
  first,
  current,
}: {
  businessId: string;
  report: Report;
  /** El mes en que se creó el negocio: antes no hay nada. */
  first: string;
  current: string;
}) {
  const [editing, setEditing] = useState<PlaceReport | null>(null);
  const { month, previous, places, isByStaff } = report;
  const base = `/panel/${businessId}/cuentas/mes`;
  const rows = [
    ['Entró', report.inCents, previous.inCents],
    ['Salió', report.outCents, previous.outCents],
    ['Te quedó', report.inCents - report.outCents, previous.inCents - previous.outCents],
  ] as const;

  const step = (count: number, label: string, Icon: typeof ChevronLeftIcon) => {
    const to = addMonths(month, count);
    if (to < first || to > current) return <span className="size-11" />;
    return (
      <GoLink href={`${base}?mes=${to}`} scroll={false} aria-label={label} className={ROUND}>
        <Icon className="size-5" aria-hidden="true" />
      </GoLink>
    );
  };

  return (
    <>
      <div className="flex max-w-[680px] items-center justify-between gap-3">
        {step(-1, 'Mes anterior', ChevronLeftIcon)}
        <h2 className="letrero-2" aria-live="polite">
          {formatMonthYear(month)}
        </h2>
        {step(1, 'Mes siguiente', ChevronRightIcon)}
      </div>

      <div className="max-w-[680px]">
        <table className="w-full text-right">
          <thead>
            <tr className="border-b border-foreground">
              <td />
              <th scope="col" className="py-2 font-semibold first-letter:uppercase">
                {nameOf(month)}
              </th>
              <th scope="col" className="py-2 font-normal text-muted-foreground first-letter:uppercase">
                {nameOf(previous.month)}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, now, before], i) => (
              <tr key={label} className="border-b">
                <th scope="row" className="py-3 text-left font-semibold">
                  {label}
                </th>
                <td className={cn('py-3', i === 2 ? 'letrero-2' : 'font-semibold', now < 0 && 'text-destructive')}>
                  {formatCents(now)}
                </td>
                <td className="py-3 text-muted-foreground">{formatCents(before)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {previous.isPartial && (
          <p className="pt-2.5 text-muted-foreground">
            Como {nameOf(month)} no ha terminado, de {nameOf(previous.month)} se cuentan los mismos
            días.
          </p>
        )}
        {report.movements.length > 0 && (
          // Un enlace corriente: el navegador guarda el archivo sin cambiar de página.
          <a href={`${base}/excel?mes=${month}`} download className={actionClass('secondary', 'mt-4')}>
            Descargar para Excel
          </a>
        )}
      </div>

      <section className="mt-3 max-w-[680px]">
        <SectionTitle>{isByStaff ? 'Lo de cada barbero' : 'Lo de cada cancha'}</SectionTitle>
        <p className="pt-2.5 text-muted-foreground">
          {isByStaff ? 'Citas' : 'Reservas'} que ya se cumplieron, sin contar a quien no llegó. Suma
          lo que valen, aunque falte cobrar alguna.
        </p>
        {places.map((place) => (
          <div key={place.id} className="flex items-start justify-between gap-4 border-b py-3">
            <span>
              <span className="block font-semibold">{place.name}</span>
              <span className="block text-[15px] text-muted-foreground">
                {isByStaff
                  ? plural(place.bookings, 'cita', 'citas')
                  : plural(place.bookings, 'reserva', 'reservas')}
              </span>
            </span>
            <span className="text-right">
              <strong className="block">{formatCents(place.soldCents)}</strong>
              {isByStaff && (
                <Action
                  variant="link"
                  className="min-h-11 pr-0 text-right"
                  onClick={() => setEditing(place)}
                >
                  {place.shareCents === null
                    ? 'Poner cuánto le toca'
                    : `Le tocan ${formatCents(place.shareCents)} (${place.sharePercentage}%)`}
                </Action>
              )}
            </span>
          </div>
        ))}
        {places.length === 0 && (
          <p className="pt-3">Todavía no hay {isByStaff ? 'citas cumplidas' : 'reservas cumplidas'} este mes.</p>
        )}
      </section>

      {editing && <ShareSheet place={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function ShareSheet({ place, onClose }: { place: PlaceReport; onClose: () => void }) {
  const { pending, error, setError, submit } = useSubmit();
  const [text, setText] = useState(place.sharePercentage?.toString() ?? '');

  function save(event: FormEvent) {
    event.preventDefault();
    const percentage = text === '' ? null : Number(text);
    if (percentage !== null && percentage > 100) return setError('Escribe un porcentaje de 0 a 100.');
    submit(
      () => setStaffShare(place.id, percentage),
      () => {
        onClose();
        notify('Porcentaje guardado');
      },
    );
  }

  return (
    <Sheet title={`Lo que le toca a ${place.name}`} description="Solo lo ves tú" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4.5">
        <TextField
          label="Porcentaje de cada servicio"
          hint="déjalo vacío para quitarlo"
          inputMode="numeric"
          autoComplete="off"
          placeholder="50"
          value={text}
          onChange={(event) => {
            setText(event.target.value.replace(/\D/g, '').slice(0, 3));
            setError('');
          }}
        />
        <p className="text-muted-foreground">
          Se usa en todos los meses, también los que ya pasaron. No anota el pago: cuando le pagues,
          anótalo como gasto.
        </p>
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Guardando…' : 'Guardar'}
        </Action>
      </form>
    </Sheet>
  );
}
