import Link from 'next/link';
import { getSession } from '@/lib/server/session';
import { Logo } from './logo';
import { LogoutButton } from './logout-button';
import { OutsidePanel } from './outside-panel';

const LINK =
  'inline-flex min-h-11 items-center rounded-lg px-2 font-semibold max-[359px]:px-1.5 whitespace-nowrap outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50';

export async function SessionNav() {
  const session = await getSession();

  return (
    <OutsidePanel>
    <header
        className="bg-cupo"
        style={{ viewTransitionName: 'encabezado' }}
      >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-2.5 sm:px-7">
        <Logo href="/" />
        <nav className="flex items-center gap-1 text-[15px] max-[359px]:gap-0 max-[359px]:text-sm">
          {!session && (
            <>
              <Link href="/para-negocios" className={LINK}>
                Para negocios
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
          {session && session.role !== 'customer' && (
            <>
              {session.role === 'admin' && (
                <Link href="/admin" className={LINK}>
                  Admin
                </Link>
              )}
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
