import { TextField } from '@/components/kit';

export function EmailField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <TextField
      label="Tu correo"
      name="email"
      type="email"
      inputMode="email"
      autoComplete="email"
      autoCapitalize="none"
      spellCheck={false}
      placeholder="nombre@correo.com"
      maxLength={254}
      value={value}
      onChange={({ target }) => onChange(target.value)}
    />
  );
}
