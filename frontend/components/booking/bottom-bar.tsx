import type { ReactNode } from 'react';

/** Lo elegido y el botón para seguir, siempre a la vista. */
export function BottomBar({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 flex animate-in slide-in-from-bottom-6 duration-200 items-center justify-between gap-4 border-t-2 border-primary bg-background px-5 py-3">
      <p className="leading-tight" aria-live="polite">
        <span className="letrero-3 block">{title}</span>
        <span className="block text-[15px] text-muted-foreground">{detail}</span>
      </p>
      {children}
    </div>
  );
}
