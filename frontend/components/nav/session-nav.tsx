import Link from 'next/link';
import { listManagedBusinesses } from '@/lib/server/businesses';
import { getSession, type Session } from '@/lib/server/session';
import { Logo } from './logo';
import { LogoutButton } from './logout-button';
import { OutsidePanel } from './outside-panel';

const LINK =
  'inline-flex min-h-11 items-center rounded-lg px-2 font-semibold max-[359px]:px-1.5 whitespace-nowrap outline-none hover:bg-white/15 focus-visible:ring-3 focus-visible:ring-white/60';

/** Quien administra Reservanza solo ve su agenda si también tiene un negocio. */
async function hasAgenda(session: Session): Promise<boolean> {
  if (session.role !== 'admin') return session.role !== 'customer';
  const businesses = await listManagedBusinesses(session.token).catch(() => []);
  return businesses.length > 0;
}

export async function SessionNav() {
  const session = await getSession();
  const showAgenda = !!session && (await hasAgenda(session));

  return (
    <OutsidePanel>
    <header
        className="bg-primary text-white"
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
              {showAgenda && (
                <Link href="/panel" className={LINK}>
                  Mi agenda
                </Link>
              )}
              <LogoutButton />
            </>
          )}
        </nav>
      </div>
    </header>
    </OutsidePanel>
  );
}
