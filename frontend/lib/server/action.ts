import 'server-only';
import { apiFetch, ApiError } from './api';
import { requirePanel } from './session';

export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** Llama al backend sin sesión y devuelve el error como texto para mostrarlo. */
export async function publicRequest<T>(
  method: Method,
  path: string,
  body?: unknown,
  token?: string,
): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await apiFetch<T>(path, { method, token, body }) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Lo mismo, con la sesión del panel. */
export async function panelRequest<T>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<ActionResult<T>> {
  const { token } = await requirePanel();
  return publicRequest(method, path, body, token);
}
