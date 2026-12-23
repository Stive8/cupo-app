import type { ExpenseCategory, Movement } from '@/lib/types/api';

export const KINDS: Record<Movement['kind'], string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  wompi: 'Anticipo por la app',
  direct: 'Anticipo a tu cuenta',
  refund: 'Devolución',
  expense: 'Gasto',
};

export const CATEGORIES: [ExpenseCategory, string][] = [
  ['rent', 'Arriendo'],
  ['utilities', 'Servicios públicos'],
  ['maintenance', 'Mantenimiento'],
  ['staff', 'Personal'],
  ['other', 'Otro'],
];

/** Quién pagó, o en qué se gastó. */
export const titleOf = (movement: Movement) =>
  movement.customerName ?? CATEGORIES.find(([id]) => id === movement.category)?.[1] ?? 'Otro';
