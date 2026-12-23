'use client';

import { GoLink } from '@/components/nav/going';
import { usePathname } from 'next/navigation';
import { CalendarDaysIcon, StoreIcon, UsersIcon, WalletIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { path: '', label: 'Agenda', Icon: CalendarDaysIcon },
  { path: '/clientes', label: 'Clientes', Icon: UsersIcon },
  { path: '/cuentas', label: 'Cuentas', Icon: WalletIcon, ownerOnly: true },
  { path: '/negocio', label: 'Mi negocio', Icon: StoreIcon },
];

/** Las secciones: a un lado en el computador, arriba en la tableta y abajo, al alcance del pulgar, en el celular. */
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
          : 'hidden self-stretch md:flex lg:flex-col lg:gap-1',
      )}
    >
      {sections.map(({ path, label, Icon }) => {
        const href = base + path;
        const active = path ? pathname.startsWith(href) : pathname === href;
        return (
          <GoLink
            key={path}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group flex items-center justify-center font-semibold outline-none',
              bottom
                ? 'min-h-16 flex-1 flex-col gap-0.5 text-sm text-muted-foreground aria-[current=page]:text-foreground'
                : 'gap-2.5 px-3 whitespace-nowrap text-on-primary-muted hover:text-white focus-visible:ring-3 focus-visible:ring-white/60 aria-[current=page]:bg-primary aria-[current=page]:text-white lg:min-h-12 lg:justify-start lg:rounded-xl lg:hover:bg-white/10 lg:aria-[current=page]:hover:bg-primary',
            )}
          >
            <span
              className={cn(
                bottom &&
                  'grid h-8 w-14 place-items-center rounded-hora transition-colors duration-200 group-focus-visible:ring-3 group-focus-visible:ring-ring/50 group-aria-[current=page]:bg-primary group-aria-[current=page]:text-cupo',
              )}
            >
              <Icon
                className={bottom ? 'size-5.5' : 'size-5 group-aria-[current=page]:text-cupo'}
                aria-hidden="true"
              />
            </span>
            {label}
          </GoLink>
        );
      })}
    </nav>
  );
}
