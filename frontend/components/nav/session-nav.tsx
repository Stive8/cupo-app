import Link from 'next/link';
import { getSession } from '@/lib/server/session';
import { Logo } from './logo';
import { LogoutButton } from './logout-button';
import { OutsidePanel } from './outside-panel';

const LINK =
  'inline-flex min-h-11 items-center rounded-lg px-2 font-medium whitespace-nowrap text-foreground/80 hover:bg-muted hover:text-foreground';

export async function SessionNav() {
  const session = await getSession();

  return (
    <OutsidePanel>
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-2.5 sm:px-7">
        <Logo href="/" />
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
