'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { PlusIcon } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { createExpense, removeExpense, undoCollect } from '@/app/panel/actions';
import { Action, Chip, ErrorText, Segmented } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { PriceField } from '@/components/wizard/steps';
import { formatCents, formatMonth, formatRelativeDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  AccountsPeriod,
  AccountsSummary,
  ExpenseCategory,
  Movement,
} from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

const PERIODS = [
  ['day', 'Hoy'],
  ['week', 'Semana'],
  ['month', 'Mes'],
] as const;
const PERIOD_QUERY: Record<AccountsPeriod, string> = {
  day: '',
  week: '?periodo=semana',
  month: '?periodo=mes',
};

const KINDS: Record<Movement['kind'], string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  wompi: 'Anticipo por la app',
  refund: 'Devolución',
  expense: 'Gasto',
};

const CATEGORIES: [ExpenseCategory, string][] = [
  ['rent', 'Arriendo'],
  ['utilities', 'Servicios públicos'],
  ['maintenance', 'Mantenimiento'],
  ['staff', 'Personal'],
  ['other', 'Otro'],
];

const titleOf = (movement: Movement) =>
  movement.customerName ?? CATEGORIES.find(([id]) => id === movement.category)?.[1] ?? 'Otro';

/** Lo anotado a mano se puede quitar; lo que pasó por la app, no. */
const isManual = (movement: Movement) => ['cash', 'transfer', 'expense'].includes(movement.kind);

const ROW = 'flex w-full items-center justify-between gap-4 border-b py-3 text-left';

export function Accounts({
  businessId,
  period,
  summary,
  missingCents,
}: {
  businessId: string;
  period: AccountsPeriod;
  summary: AccountsSummary;
  /** Lo que falta por cobrar de los partidos de hoy. */
  missingCents: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [loading, startLoading] = useTransition();
  const [addingExpense, setAddingExpense] = useState(false);
  const [selected, setSelected] = useState<Movement | null>(null);

  const left = summary.inCents - summary.outCents;
  const heading = {
    day: 'Te quedan de hoy',
    week: 'Te quedan de esta semana',
    month: `Te quedan de ${formatMonth(summary.to)}`,
  }[period];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl leading-[1.15] font-semibold tracking-tight">
          Cuentas
        </h1>
        <Segmented
          label="Periodo"
          value={period}
          options={PERIODS}
          onChange={(next) =>
            startLoading(() => router.push(pathname + PERIOD_QUERY[next], { scroll: false }))
          }
        />
      </div>

      <div
        className={cn('flex flex-col gap-7 transition-opacity', loading && 'opacity-50')}
        aria-busy={loading}
      >
        <div>
          <p className="text-muted-foreground">{heading}</p>
          <p className="font-heading text-[46px] leading-[1.1] font-semibold tracking-tight">
            {formatCents(left)}
          </p>
          <p className="mt-1">
            Entraron <strong>{formatCents(summary.inCents)}</strong> y salieron{' '}
            <strong>{formatCents(summary.outCents)}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap gap-x-14 gap-y-7">
          <section className="flex-1 basis-70">
            <h2 className="flex min-h-12 items-center border-b border-foreground font-heading text-[19px] font-semibold">
              Cómo te pagaron
            </h2>
            {(['cash', 'transfer', 'wompi'] as const).map((kind) => (
              <div key={kind} className={ROW}>
                <span>{kind === 'wompi' ? 'Anticipos por la app' : KINDS[kind]}</span>
                <strong>{formatCents(summary.byProvider[kind])}</strong>
              </div>
            ))}
            {period === 'day' && missingCents > 0 && (
              <p className="py-3 text-muted-foreground">
                Hoy te falta cobrar {formatCents(missingCents)}.
              </p>
            )}
          </section>

          <section className="flex-1 basis-80">
            <div className="flex items-center justify-between border-b border-foreground">
              <h2 className="font-heading text-[19px] font-semibold">
                {period === 'day' ? 'Movimientos' : 'Día por día'}
              </h2>
              <Action variant="link" className="gap-1" onClick={() => setAddingExpense(true)}>
                <PlusIcon className="size-4.5" aria-hidden="true" />
                Anotar gasto
              </Action>
            </div>
            {summary.movements.map((movement) => (
              <MovementRow
                key={`${movement.kind}-${movement.id}`}
                movement={movement}
                onOpen={() => setSelected(movement)}
              />
            ))}
            {summary.days.map(({ day, inCents, outCents }) => (
              <div key={day} className={ROW}>
                <span>
                  <span className="block font-semibold">{formatRelativeDay(day)}</span>
                  <span className="block text-[15px] text-muted-foreground">
                    {outCents ? `Salieron ${formatCents(outCents)}` : 'Sin gastos'}
                  </span>
                </span>
                <Amount cents={inCents - outCents} />
              </div>
            ))}
            {summary.movements.length + summary.days.length === 0 && (
              <p className="py-3 text-muted-foreground">
                Aún no hay movimientos. Aparecen al cobrar una reserva o anotar un gasto.
              </p>
            )}
          </section>
        </div>
      </div>

      {addingExpense && (
        <ExpenseSheet businessId={businessId} onClose={() => setAddingExpense(false)} />
      )}
      {selected && <MovementSheet movement={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function Amount({ cents }: { cents: number }) {
  return (
    <strong className={cn('shrink-0', cents < 0 && 'text-[#8A2508]')}>{formatCents(cents)}</strong>
  );
}

function MovementRow({ movement, onOpen }: { movement: Movement; onOpen: () => void }) {
  const content = (
    <>
      <span className="min-w-0">
        <span className="block font-semibold">{titleOf(movement)}</span>
        <span className="block text-[15px] text-muted-foreground">{KINDS[movement.kind]}</span>
      </span>
      <Amount cents={movement.amountCents} />
    </>
  );
  return isManual(movement) ? (
    <button
      type="button"
      onClick={onOpen}
      className={cn(ROW, 'cursor-pointer outline-none hover:bg-muted/60 focus-visible:bg-accent')}
    >
      {content}
    </button>
  ) : (
    <div className={ROW}>{content}</div>
  );
}

function MovementSheet({ movement, onClose }: { movement: Movement; onClose: () => void }) {
  const { pending, error, submit } = useSubmit();
  const isExpense = movement.kind === 'expense';
  return (
    <Sheet
      title={`${titleOf(movement)}, ${formatCents(Math.abs(movement.amountCents))}`}
      description={KINDS[movement.kind]}
      onClose={onClose}
    >
      <p>
        {isExpense
          ? '¿Lo anotaste por error? Quítalo y sale de tus cuentas.'
          : '¿Lo cobraste por error? Quítalo y la reserva vuelve a quedar por cobrar.'}
      </p>
      <ErrorText>{error}</ErrorText>
      <Action
        variant="secondary"
        disabled={pending}
        onClick={() =>
          submit(
            () => (isExpense ? removeExpense(movement.id) : undoCollect(movement.id)),
            () => {
              onClose();
              notify(isExpense ? 'Gasto quitado' : 'Cobro quitado');
            },
          )
        }
      >
        {isExpense ? 'Quitar gasto' : 'Quitar cobro'}
      </Action>
    </Sheet>
  );
}

function ExpenseSheet({ businessId, onClose }: { businessId: string; onClose: () => void }) {
  const { pending, error, setError, submit } = useSubmit();
  const [amount, setAmount] = useState(0);
  const [category, setCategory] = useState<ExpenseCategory | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!amount) return setError('Escribe cuánto pagaste.');
    if (!category) return setError('Elige en qué lo gastaste.');
    submit(
      () => createExpense(businessId, { amountCents: amount * 100, category }),
      (expense) => {
        onClose();
        notify('Gasto guardado', () => removeExpense(expense.id));
      },
    );
  }

  return (
    <Sheet title="Anotar gasto" description="Queda en las cuentas de hoy" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4.5">
        <PriceField
          label="¿Cuánto pagaste?"
          value={amount}
          onChange={(pesos) => {
            setAmount(pesos);
            setError('');
          }}
        />
        <div>
          <p className="mb-1.5 font-semibold">¿En qué?</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map(([id, label]) => (
              <Chip
                key={id}
                selected={id === category}
                onClick={() => {
                  setCategory(id);
                  setError('');
                }}
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {pending ? 'Guardando…' : 'Guardar gasto'}
        </Action>
      </form>
    </Sheet>
  );
}
