/** Acepta solo rutas internas, para que un enlace no pueda enviar a otro sitio tras el login. */
export function safeRedirect(path: string | null): string | null {
  return path && /^\/(?![/\\])/.test(path) ? path : null;
}
