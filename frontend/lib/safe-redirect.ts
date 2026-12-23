import type { UserRole } from './types/api';

/** Acepta solo rutas internas, para que un enlace no pueda enviar a otro sitio tras el login. */
export function safeRedirect(path: string | null): string | null {
  return path && /^\/(?![/\\])/.test(path) ? path : null;
}

/** La pantalla principal de cada quien después de entrar. */
export function homeFor(role: UserRole): string {
  if (role === 'customer') return '/reservas';
  return role === 'admin' ? '/admin' : '/panel';
}

/**
 * Al entrar o salir de la cuenta se recarga la página: si no, el navegador puede usar una
 * redirección guardada de cuando no había sesión y devolver a la persona al inicio de sesión.
 */
export function goAfterAuth(path: string): void {
  window.location.replace(path);
}
