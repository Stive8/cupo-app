'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { path: '', label: 'Agenda' },
  { path: '/clientes', label: 'Clientes' },
  { path: '/cuentas', label: 'Cuentas', ownerOnly: true },
  { path: '/negocio', label: 'Mi negocio' },
];

/** Las secciones: arriba en el computador y abajo, al alcance del pulgar, en el celular. */
export function PanelNav({
  businessId,
  isOwner,
  bottom,
}: {
  businessId: string;
  isOwner: boolean;
  bottom?: boolean;
}) {
  const pathname = usePathname();
  const base = `/panel/${businessId}`;
  const sections = SECTIONS.filter((section) => isOwner || !section.ownerOnly);

  return (
    <nav
      aria-label="Secciones"
      className={cn(
        bottom
          ? 'sticky bottom-0 z-20 flex border-t bg-background pb-[env(safe-area-inset-bottom)] sm:hidden'
          : 'hidden self-stretch sm:flex',
      )}
    >
      {sections.map(({ path, label }) => {
        const href = base + path;
        const active = path ? pathname.startsWith(href) : pathname === href;
        return (
          <Link
            key={path}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center justify-center border-b-3 border-transparent font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:underline aria-[current=page]:border-primary aria-[current=page]:text-foreground',
              bottom ? 'min-h-15 flex-1 text-sm' : 'px-3.5',
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
