import Link from 'next/link';

export function Logo({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg font-heading text-xl font-bold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-lg bg-primary text-lg text-primary-foreground"
      >
        C
      </span>
      Cupo
    </Link>
  );
}
