import { Transform } from 'class-transformer';

const onString = (fn: (value: string) => string) =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? fn(value) : value,
  );

export const Trim = () => onString((value) => value.trim());

export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const NormalizeEmail = () => onString(normalizeEmail);

/** Lleva un celular colombiano ("300 123 4567") al formato internacional "+573001234567". */
export function normalizePhone(value: string): string {
  const compact = value.replace(/[\s().-]/g, '');
  if (/^3\d{9}$/.test(compact)) return `+57${compact}`;
  if (/^573\d{9}$/.test(compact)) return `+${compact}`;
  return compact;
}
export const NormalizePhone = () => onString(normalizePhone);
