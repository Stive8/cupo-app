const KEY = 'cupo_portada';

/**
 * Anota que a este negocio se llegó tocándolo en la portada. Vive en la pestaña:
 * se borra al cerrarla y no viaja si alguien copia el enlace.
 */
export function rememberVisit(businessId: string): void {
  try {
    sessionStorage.setItem(KEY, businessId);
  } catch {
    // Con el almacenamiento apagado, cuenta como que llegó por el enlace.
  }
}

/** Por dónde llegó quien está reservando en este negocio. */
export function visitSource(businessId: string): 'marketplace' | 'link' {
  try {
    return sessionStorage.getItem(KEY) === businessId ? 'marketplace' : 'link';
  } catch {
    return 'link';
  }
}
