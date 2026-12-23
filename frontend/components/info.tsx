import type { ReactNode } from 'react';
import Link from 'next/link';

/** Página de solo lectura: ayuda, contacto y textos legales. */
export function InfoPage({
  title,
  intro,
  since,
  children,
}: {
  title: string;
  intro: ReactNode;
  /** Desde cuándo rige, en los textos legales. */
  since?: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-heading text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
        {title}
      </h1>
      {since && <p className="mt-2 text-[15px] text-muted-foreground">Vigente desde el {since}</p>}
      <p className="mt-4 text-[17px]">{intro}</p>
      <div className="mt-8 flex flex-col gap-8">{children}</div>
    </article>
  );
}

export function InfoSection({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-3 leading-relaxed">
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function InfoList({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-primary">{children}</ul>;
}

/** Enlace dentro de un párrafo. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  const className = 'font-semibold underline underline-offset-[3px] hover:text-primary';
  return href.startsWith('/') || href.startsWith('#') ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className}>
      {children}
    </a>
  );
}
