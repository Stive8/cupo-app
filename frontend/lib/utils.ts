import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/** Los radios de la marca, para que uno reemplace a otro. */
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ['hora', 'boton', 'tarjeta'] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Agrupa en el orden en que aparece cada clave. `Map.groupBy` no existe en celulares viejos. */
export function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}
