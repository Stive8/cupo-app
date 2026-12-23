import Link from 'next/link';
import { getSession } from '@/lib/server/session';
import { LogoutButton } from './logout-button';
import { OutsidePanel } from './outside-panel';

const LINK =
  'inline-flex min-h-11 items-center rounded-lg px-2 font-medium whitespace-nowrap text-foreground/80 hover:bg-muted hover:text-foreground';

export async function SessionNav() {
  const session = await getSession();

  return (
    <OutsidePanel>
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-heading text-lg font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            C
          </span>
          Cupo
        </Link>
        <nav className="flex items-center gap-1 text-[15px]">
          {!session && (
            <>
              <Link href="/login" className={LINK}>
                Soy un negocio
              </Link>
              <Link href="/entrar" className={LINK}>
                Mis reservas
              </Link>
            </>
          )}
          {session?.role === 'customer' && (
            <>
              <Link
                href="/reservas"
                className={LINK}
              >
                Mis reservas
              </Link>
              <LogoutButton />
            </>
          )}
          {(session?.role === 'business_owner' || session?.role === 'business_staff') && (
            <>
              <Link
                href="/panel"
                className={LINK}
              >
                Mi agenda
              </Link>
              <LogoutButton />
            </>
          )}
        </nav>
      </div>
    </header>
    </OutsidePanel>
  );
}
