import 'server-only';
import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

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
  if (res.status === 401 && options.token) redirect('/login?expired=1');

  if (!res.ok) {
    if (res.status === 429) {
      throw new ApiError('Hiciste muchos intentos seguidos. Espera un minuto y vuelve a probar', 429);
    }
    const rawMessage = json?.message ?? `Error ${res.status}`;
    const message = Array.isArray(rawMessage) ? rawMessage.join(', ') : rawMessage;
    throw new ApiError(message, res.status);
  }

  return (json as { data: T }).data;
}
