import 'server-only';
import { apiFetch, ApiError } from './api';
import { requirePanel } from './session';

export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

/** Llama al backend con la sesión del panel y devuelve el error como texto para mostrarlo. */
export async function panelRequest<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<ActionResult<T>> {
  const { token } = await requirePanel();
  try {
    return { ok: true, data: await apiFetch<T>(path, { method, token, body }) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, error: error.message };
    throw error;
  }
}
