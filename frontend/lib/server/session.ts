import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import { decodeJwt, jwtVerify } from 'jose';
import type { LoginResult, UserRole } from '../types/api';
import { apiFetch, ApiError } from './api';

export const SESSION_COOKIE = 'cupo_session';

export interface Session {
  token: string;
  userId: string;
  role: UserRole;
}

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET no está configurado en el frontend');
  return new TextEncoder().encode(secret);
}

export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());
    return {
      token,
      userId: payload.sub as string,
      role: payload.role as UserRole,
    };
  } catch {
    return null;
  }
});

export async function requireSession(redirectTo = '/login'): Promise<Session> {
  const session = await getSession();
  if (!session) {
    redirect(redirectTo);
  }
  return session;
}

export async function requireRole(role: UserRole | UserRole[], fallback = '/'): Promise<Session> {
  const session = await requireSession();
  if (![role].flat().includes(session.role)) {
    redirect(fallback);
  }
  return session;
}

/** Quien administra Reservanza también puede tener negocios propios. */
export const OWNER_ROLES: UserRole[] = ['business_owner', 'admin'];
const PANEL_ROLES: UserRole[] = [...OWNER_ROLES, 'business_staff'];

/** Deja pasar a quienes manejan un negocio: el dueño y sus encargados. */
export function requirePanel(): Promise<Session> {
  return requireRole(PANEL_ROLES);
}

/** Entra o crea la cuenta en el backend y deja la sesión en una cookie que el navegador no puede leer. */
export async function openSession(path: string, body: unknown): Promise<NextResponse> {
  try {
    const result = await apiFetch<LoginResult>(path, { method: 'POST', body });
    const response = NextResponse.json({ success: true, user: result.user });
    response.cookies.set(SESSION_COOKIE, result.accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      // La cookie dura lo mismo que la sesión que abrió el backend.
      expires: new Date(decodeJwt(result.accessToken).exp! * 1000),
    });
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json({ success: false, message: 'Algo falló de nuestro lado. Intenta de nuevo en un momento' }, { status: 500 });
  }
}
