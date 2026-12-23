'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDaysIcon, StoreIcon, UsersIcon, WalletIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { path: '', label: 'Agenda', Icon: CalendarDaysIcon },
  { path: '/clientes', label: 'Clientes', Icon: UsersIcon },
  { path: '/cuentas', label: 'Cuentas', Icon: WalletIcon, ownerOnly: true },
  { path: '/negocio', label: 'Mi negocio', Icon: StoreIcon },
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
          ? 'sticky bottom-0 z-20 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden'
          : 'hidden self-stretch md:flex',
      )}
    >
      {sections.map(({ path, label, Icon }) => {
        const href = base + path;
        const active = path ? pathname.startsWith(href) : pathname === href;
        return (
          <Link
            key={path}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center justify-center border-transparent font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:underline aria-[current=page]:border-primary aria-[current=page]:text-primary',
              bottom ? 'min-h-16 flex-1 flex-col gap-1 border-t-3 text-sm' : 'gap-2 border-b-3 px-3 whitespace-nowrap',
            )}
          >
            <Icon className={bottom ? 'size-6' : 'size-5'} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
