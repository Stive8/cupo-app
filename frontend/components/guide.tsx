import type { ReactNode } from 'react';
import { Action } from '@/components/kit';

/** Tres pasos cortos para la primera vez. Se cierra y no vuelve a salir. */
export function Guide({
  title,
  steps,
  onHide,
}: {
  title: string;
  steps: { title: string; text: string; action?: ReactNode }[];
  onHide: () => Promise<void>;
}) {
  return (
    <section className="rounded-[14px] border border-line p-4.5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="letrero-2">{title}</h2>
        <form action={onHide}>
          <Action type="submit" variant="link" className="-mt-2 min-h-11">
            Entendido
          </Action>
        </form>
      </div>
      <ol className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-3">
        {steps.map(({ title, text, action }, i) => (
          <li key={title} className="flex gap-3.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary letrero-3 text-white">
              {i + 1}
            </span>
            <div className="min-w-0">
              <h3 className="font-bold">{title}</h3>
              <p className="text-[15px] text-muted-foreground">{text}</p>
              {action}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
