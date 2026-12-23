import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { isBackendAsleep } from '@/lib/server/backend';
import { wakingPage } from '@/lib/server/waking-page';

const SESSION_COOKIE = 'cupo_session';

/** Reservar no pide sesión; solo ver todas las reservas de un celular. */
const PROTECTED: { prefix: string; roles: string[]; login: string }[] = [
  { prefix: '/panel', roles: ['business_owner', 'business_staff', 'admin'], login: '/login' },
  { prefix: '/admin', roles: ['admin'], login: '/login' },
  { prefix: '/reservas', roles: ['customer'], login: '/entrar' },
];

function getSecret() {
  return new TextEncoder().encode(process.env.JWT_SECRET ?? '');
}

function redirectToLogin(request: NextRequest, login: string) {
  const url = new URL(login, request.url);
  url.searchParams.set('redirect', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url);
}

/** Una visita que abre o recarga la página, no un clic dentro de la app. */
const isPageLoad = (request: NextRequest) =>
  request.method === 'GET' && !!request.headers.get('accept')?.includes('text/html');

export async function proxy(request: NextRequest) {
  if (isPageLoad(request) && (await isBackendAsleep())) return wakingPage();

  const match = PROTECTED.find((entry) => request.nextUrl.pathname.startsWith(entry.prefix));
  if (!match) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return redirectToLogin(request, match.login);

  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (!match.roles.includes(String(payload.role))) {
      // Entró con el celular y va al panel, o al revés: le toca la otra entrada.
      const isOtherAccount = (payload.role === 'customer') !== match.roles.includes('customer');
      return isOtherAccount
        ? redirectToLogin(request, match.login)
        : NextResponse.redirect(new URL('/', request.url));
    }
  } catch {
    return redirectToLogin(request, match.login);
  }

  return NextResponse.next();
}

export const config = {
  // Todas las páginas, sin las rutas de la API ni los archivos.
  matcher: ['/((?!api/|_next/|.*\\.[a-z0-9]+$).*)'],
};
