import 'server-only';
import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { decodeJwt } from 'jose';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const UNAVAILABLE = 'Algo falló de nuestro lado. Intenta de nuevo en un momento';

/** Quien reserva entra con su celular; los negocios, con correo. */
const loginFor = (token: string) =>
  decodeJwt(token).role === 'customer' ? '/entrar?expired=1' : '/login?expired=1';

interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  query?: Record<string, string | undefined>;
}

/**
 * El backend limita las peticiones por visitante. Como todas salen de este
 * servidor, se le pasa la IP real firmada para que no las cuente como una sola.
 */
async function clientIpHeaders(): Promise<Record<string, string>> {
  const secret = process.env.JWT_SECRET;
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim();
  if (!secret || !ip) return {};
  return {
    'x-client-ip': ip,
    'x-client-signature': createHmac('sha256', secret).update(`client-ip:${ip}`).digest('hex'),
  };
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const url = new URL(`${BACKEND_URL}${path}`);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, value);
  }

  const clientIp = await clientIpHeaders();
  const res = await fetch(url.toString(), {
    method: options.method ?? 'GET',
    headers: {
      ...clientIp,
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  }).catch(() => {
    throw new ApiError('No pudimos conectar con el servidor. Intenta de nuevo en un momento', 503);
  });

  const json = await res.json().catch(() => null);

  // Con token, un 401 significa que la sesión dejó de ser válida.
  if (res.status === 401 && options.token) redirect(loginFor(options.token));

  if (!res.ok) {
    const rawMessage = json?.message ?? UNAVAILABLE;
    const message = Array.isArray(rawMessage) ? rawMessage.join('. ') : rawMessage;
    throw new ApiError(message, res.status);
  }

  return (json as { data: T }).data;
}
