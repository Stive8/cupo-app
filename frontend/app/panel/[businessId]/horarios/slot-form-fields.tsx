import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Service } from '@/lib/types/api';

export function ServiceSelect({ id, services }: { id: string; services: Service[] }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Servicio</Label>
      <select
        id={id}
        name="serviceId"
        required
        className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
      >
        {services.map((service) => (
          <option key={service.id} value={service.id}>
            {service.name} ({service.durationMinutes} min)
          </option>
        ))}
      </select>
    </div>
  );
}

export function Field({
  id,
  label,
  ...input
}: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required {...input} />
    </div>
  );
}
