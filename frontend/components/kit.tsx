import type { ComponentProps, ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/40';

const ACTION = {
  primary: 'rounded-[10px] bg-primary px-6 text-primary-foreground hover:bg-primary-hover',
  secondary: 'rounded-[10px] border-2 border-primary bg-background text-primary px-5 hover:bg-muted',
  danger: 'rounded-[10px] bg-destructive px-6 text-white hover:bg-[#8F1C09]',
  link: 'px-1 text-primary underline underline-offset-[3px]',
};

export function actionClass(variant: keyof typeof ACTION = 'primary', className?: string): string {
  return cn(
    'inline-flex min-h-12 cursor-pointer items-center justify-center text-center font-semibold transition-[background-color,scale] duration-150 active:scale-[0.97] disabled:cursor-default disabled:active:scale-100 disabled:opacity-50',
    FOCUS,
    ACTION[variant],
    className,
  );
}

export function Action({
  variant,
  className,
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof ACTION }) {
  return <button type="button" className={actionClass(variant, className)} {...props} />;
}

const FIELD = cn(
  'h-14 w-full rounded-[10px] border border-input bg-background px-4 text-[17px] placeholder:text-muted-foreground/80',
  FOCUS,
);

interface FieldLabel {
  label: string;
  hint?: string;
  hideLabel?: boolean;
}

function Labeled({ label, hint, hideLabel, children }: FieldLabel & { children: ReactNode }) {
  return (
    <label className="block">
      <span className={cn('mb-1.5 block font-semibold', hideLabel && 'sr-only')}>
        {label}
        {hint && <span className="font-normal text-muted-foreground"> ({hint})</span>}
      </span>
      {children}
    </label>
  );
}

export function TextField({
  label,
  hint,
  hideLabel,
  className,
  ...props
}: ComponentProps<'input'> & FieldLabel) {
  return (
    <Labeled label={label} hint={hint} hideLabel={hideLabel}>
      <input className={cn(FIELD, className)} {...props} />
    </Labeled>
  );
}

export function SelectField({
  label,
  hint,
  hideLabel,
  className,
  ...props
}: ComponentProps<'select'> & FieldLabel) {
  return (
    <Labeled label={label} hint={hint} hideLabel={hideLabel}>
      <span className="relative block">
        <select className={cn(FIELD, 'cursor-pointer appearance-none pr-11', className)} {...props} />
        <ChevronDownIcon
          className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2"
          aria-hidden="true"
        />
      </span>
    </Labeled>
  );
}

/** Tarjeta que se elige entre varias. */
export function Option({
  selected,
  className,
  ...props
}: ComponentProps<'button'> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'flex w-full cursor-pointer flex-col rounded-[14px] border border-line bg-background p-4 text-left hover:border-foreground disabled:cursor-default disabled:opacity-50',
        'transition-colors aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:shadow-[inset_0_0_0_1px_var(--primary)]',
        FOCUS,
        className,
      )}
      {...props}
    />
  );
}

export function Chip({
  selected,
  className,
  ...props
}: ComponentProps<'button'> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'min-h-11 cursor-pointer rounded-[10px] border border-input px-3.5 font-semibold transition-colors hover:border-foreground disabled:cursor-default disabled:opacity-50',
        'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground',
        FOCUS,
        className,
      )}
      {...props}
    />
  );
}

export function RoundButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-input text-xl leading-none hover:border-foreground disabled:cursor-default disabled:opacity-35',
        FOCUS,
        className,
      )}
      {...props}
    />
  );
}

/** Un rato con cupo. Con `aria-pressed`, el elegido. */
export function HourTile({ className, ...props }: ComponentProps<'button'>) {
  return <button type="button" className={cn('tablita', className)} {...props} />;
}

/** Dos o tres opciones pegadas, para cambiar de vista. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex overflow-hidden rounded-[10px] border border-input"
    >
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className="min-h-11 cursor-pointer whitespace-nowrap px-4 font-semibold outline-none focus-visible:underline aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function ErrorText({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-[10px] bg-notice px-4 py-3 font-semibold text-destructive">
      {children}
    </p>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-[10px] bg-accent px-3.5 py-2.5">{children}</p>;
}

/** Dato con su nombre a la izquierda. */
export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-semibold">{children}</span>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="border-b-2 border-foreground pb-2 letrero-2">
      {children}
    </h2>
  );
}
