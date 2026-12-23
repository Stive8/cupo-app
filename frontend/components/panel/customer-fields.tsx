import { TextField } from '@/components/kit';
import { useSendsWhatsApp } from '@/components/whatsapp-provider';
import { formatPhone, isPhone, plainText } from '@/lib/format';
import type { CustomerSummary } from '@/lib/types/api';

const MAX_SUGGESTIONS = 3;

export interface CustomerData {
  name: string;
  phone: string;
}

/** Qué falta para apartar a nombre de alguien; vacío si está completo. */
export function customerProblem({ name, phone }: CustomerData): string {
  if (!name.trim()) return 'Escribe un nombre para saber de quién es la reserva.';
  return phone && !isPhone(phone) ? 'El celular debe tener 10 números y empezar por 3.' : '';
}

/** Nombre y celular de quien llamó o llegó. Si ya ha venido, sale en la lista. */
export function CustomerFields({
  value: { name, phone },
  customers,
  onChange,
}: {
  value: CustomerData;
  customers: CustomerSummary[];
  onChange: (value: CustomerData) => void;
}) {
  const sendsWhatsApp = useSendsWhatsApp();
  const query = plainText(name);
  const suggestions =
    query.length < 2
      ? []
      : customers
          .filter((c) => plainText(c.fullName).includes(query) && c.fullName !== name)
          .slice(0, MAX_SUGGESTIONS);

  return (
    <>
      <TextField
        label="¿A nombre de quién?"
        value={name}
        onChange={(event) => onChange({ name: event.target.value, phone })}
        placeholder="Ej.: Andrés Gómez"
        autoComplete="off"
        maxLength={120}
      />
      {suggestions.length > 0 && (
        <div className="-mt-2.5 overflow-hidden rounded-[10px] border border-[#C9D2CB]">
          {suggestions.map((customer) => (
            <button
              key={customer.key}
              type="button"
              onClick={() =>
                onChange({ name: customer.fullName, phone: formatPhone(customer.phone ?? '') })
              }
              className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 border-b px-4 py-2 text-left outline-none last:border-b-0 hover:bg-muted focus-visible:bg-accent"
            >
              <strong>{customer.fullName}</strong>
              <span className="text-muted-foreground">{formatPhone(customer.phone ?? '')}</span>
            </button>
          ))}
        </div>
      )}
      <TextField
        label="Celular"
        hint={sendsWhatsApp ? 'para recordarle por WhatsApp' : 'opcional'}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        value={phone}
        onChange={(event) => onChange({ name, phone: formatPhone(event.target.value) })}
        placeholder="Ej.: 300 123 4567"
      />
    </>
  );
}
