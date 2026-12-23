import { TextField } from '@/components/kit';
import { formatPhone } from '@/lib/format';

export function PhoneField({
  label = 'Tu celular',
  value,
  onChange,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <TextField
      label={label}
      name="phone"
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      placeholder="300 123 4567"
      value={value}
      onChange={({ target }) => onChange(formatPhone(target.value))}
    />
  );
}
