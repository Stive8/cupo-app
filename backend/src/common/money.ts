/** Centavos como se leen en Colombia: 5000000 es "$50.000". */
export const formatCents = (cents: number): string =>
  `$${(cents / 100).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
