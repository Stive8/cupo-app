import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const SESSION_COOKIE = 'cupo_session';

/** Reservar no pide sesión; solo ver todas las reservas de un celular. */
const PROTECTED: { prefix: string; roles: string[]; login: string }[] = [
  { prefix: '/panel', roles: ['business_owner', 'business_staff'], login: '/login' },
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

export async function proxy(request: NextRequest) {
  const match = PROTECTED.find((entry) => request.nextUrl.pathname.startsWith(entry.prefix));
  if (!match) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return redirectToLogin(request, match.login);

  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (!match.roles.includes(String(payload.role))) {
      return NextResponse.redirect(new URL('/', request.url));
    }
  } catch {
    return redirectToLogin(request, match.login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/panel/:path*', '/reservas/:path*'],
};
