import 'server-only';

/** Sin la barra final, que sobra al copiar la dirección del navegador. */
export const BACKEND_URL = (process.env.BACKEND_URL?.trim() || 'http://localhost:3000').replace(
  /\/+$/,
  '',
);

const WAKE_RETRY_MS = 3_000;
const WAKE_LIMIT_MS = 90_000;
const PROBE_TIMEOUT_MS = 3_000;
/** Render duerme el backend a los 15 minutos sin visitas; se vuelve a mirar antes. */
const AWAKE_MS = 10 * 60_000;

/**
 * Render marca así las respuestas que da él mientras el plan gratis despierta.
 * La petición no alcanzó a llegar a la app: repetirla no reserva ni paga dos veces.
 */
const isWaking = (res: Response) =>
  !!res.headers.get('x-render-routing')?.includes('hibernate');

/** `fetch` al backend, que espera si estaba dormido. */
export async function fetchBackend(url: string, init?: RequestInit): Promise<Response> {
  const deadline = Date.now() + WAKE_LIMIT_MS;
  for (;;) {
    const res = await fetch(url, init);
    if (!isWaking(res) || Date.now() >= deadline) return res;
    await res.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, WAKE_RETRY_MS));
  }
}

let awakeUntil = 0;

/**
 * Mira si el backend está dormido; la misma consulta lo despierta. Si está
 * caído por otra razón responde que no, para que se vea la página de error.
 */
export async function isBackendAsleep(): Promise<boolean> {
  if (Date.now() < awakeUntil) return false;
  try {
    const res = await fetch(`${BACKEND_URL}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (isWaking(res)) return true;
    if (res.ok) awakeUntil = Date.now() + AWAKE_MS;
    return false;
  } catch (error) {
    return (error as Error).name === 'TimeoutError';
  }
}
