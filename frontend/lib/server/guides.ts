import 'server-only';
import { cookies } from 'next/headers';

/** Las ayudas de la primera vez: para quien reserva y para el negocio. */
export type Guide = 'reservar' | 'negocio';

const cookieOf = (guide: Guide) => `cupo_guia_${guide}`;

export async function isGuideHidden(guide: Guide): Promise<boolean> {
  return (await cookies()).has(cookieOf(guide));
}

export async function rememberGuideHidden(guide: Guide): Promise<void> {
  (await cookies()).set(cookieOf(guide), '1', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 365 * 24 * 60 * 60,
  });
}
