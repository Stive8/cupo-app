import type { ReactNode } from 'react';

/** Se abre en otra pestaña para no perder lo que ya escribió. */
function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" className="underline underline-offset-[3px]">
      {children}
    </a>
  );
}

/** Va antes del botón: tocarlo es la autorización para usar los datos (Ley 1581 de 2012). */
export function AcceptTerms({ when }: { when: string }) {
  return (
    <p className="text-[15px] text-muted-foreground">
      {when}, aceptas los <LegalLink href="/terminos">términos</LegalLink> y autorizas que usemos
      tus datos como dice la <LegalLink href="/privacidad">política de datos</LegalLink>.
    </p>
  );
}
