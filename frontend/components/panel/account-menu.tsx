'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Menu } from '@base-ui/react/menu';
import {
  CheckIcon,
  ChevronDownIcon,
  CircleHelpIcon,
  ExternalLinkIcon,
  LogOutIcon,
  SparkleIcon,
  StoreIcon,
} from 'lucide-react';
import { logout } from '@/components/nav/logout-button';

const ITEM =
  'flex min-h-12 cursor-pointer items-center gap-3 rounded-boton px-3 font-semibold outline-none data-highlighted:bg-muted';
const ICON = 'size-5 shrink-0 text-muted-foreground';

/** El nombre del negocio abre lo que no es del día a día: cambiar de negocio, ayuda y salir. */
export function AccountMenu({
  current,
  isOwner,
  businesses,
}: {
  current: { id: string; name: string; isPublished: boolean };
  isOwner: boolean;
  businesses: { id: string; name: string }[];
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="ml-auto flex min-h-11 min-w-0 cursor-pointer lg:w-full items-center gap-2 rounded-boton bg-white/12 px-3 font-semibold transition-colors outline-none hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/60 data-popup-open:bg-white/20">
        <StoreIcon className="size-5 shrink-0 text-cupo" aria-hidden="true" />
        <span className="truncate">{current.name}</span>
        <span className="sr-only">, abrir menú</span>
        <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} className="z-40">
          <Menu.Popup className="w-72 max-w-[calc(100vw-2rem)] rounded-tarjeta border bg-background p-1.5 shadow-lg outline-none">
            {businesses.length > 1 && (
              <>
                <Menu.Group>
                  <Menu.GroupLabel className="px-3 pt-2 pb-1 text-[15px] text-muted-foreground">
                    Tus negocios
                  </Menu.GroupLabel>
                  {businesses.map(({ id, name }) => (
                    <Item key={id} href={`/panel/${id}`}>
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      {id === current.id && (
                        <CheckIcon className="size-5 shrink-0 text-primary" aria-label="Abierto" />
                      )}
                    </Item>
                  ))}
                </Menu.Group>
                <Menu.Separator className="my-1.5 h-px bg-border" />
              </>
            )}
            {current.isPublished && (
              <Item href={`/negocios/${current.id}`}>
                <ExternalLinkIcon className={ICON} aria-hidden="true" />
                Ver mi página
              </Item>
            )}
            {isOwner && (
              <Item href={`/panel/${current.id}/premium`}>
                <SparkleIcon className={ICON} aria-hidden="true" />
                Reservanza Premium
              </Item>
            )}
            <Item href="/ayuda">
              <CircleHelpIcon className={ICON} aria-hidden="true" />
              Ayuda
            </Item>
            <Menu.Separator className="my-1.5 h-px bg-border" />
            <Menu.Item className={ITEM} onClick={logout}>
              <LogOutIcon className={ICON} aria-hidden="true" />
              Cerrar sesión
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Item({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Menu.LinkItem closeOnClick className={ITEM} render={<Link href={href} />}>
      {children}
    </Menu.LinkItem>
  );
}
