/** Pasos del registro que también se pueden cambiar después, desde "Mi negocio". */
export const EDITABLE_STEPS = ['nombre', 'lugar', 'horario', 'precio', 'anticipo'] as const;
export type EditableStep = (typeof EDITABLE_STEPS)[number];

export function isEditable(step: string): step is EditableStep {
  return (EDITABLE_STEPS as readonly string[]).includes(step);
}
