import { Note } from '@/components/kit';
import { TextLink } from '@/components/info';
import { formatPhone } from '@/lib/format';
import type { Contact } from '@/lib/server/site';

/** Los canales que estén configurados; si no hay ninguno, lo dice. */
export function ContactDetails({ contact }: { contact: Contact }) {
  const { name, city, email, whatsapp, isExample } = contact;
  if (!email && !whatsapp) {
    return <Note>Todavía no hemos publicado un canal de contacto.</Note>;
  }
  const link = (href: string, text: string) =>
    isExample ? text : <TextLink href={href}>{text}</TextLink>;
  const rows = [
    ['Responsable', name],
    ['Ciudad', city && `${city}, Colombia`],
    ['WhatsApp', whatsapp && link(`https://wa.me/57${whatsapp}`, formatPhone(whatsapp))],
    ['Correo', email && link(`mailto:${email}`, email)],
  ] as const;
  const details = (
    <dl className="flex flex-col gap-2 rounded-tarjeta bg-accent p-4">
      {rows.map(
        ([label, value]) =>
          value && (
            <div key={label} className="flex flex-wrap justify-between gap-x-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="break-all">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
  if (!isExample) return details;
  return (
    <div className="flex flex-col gap-3">
      {details}
      <Note>
        Son datos de ejemplo mientras Reservanza está en pruebas: todavía no reciben mensajes.
      </Note>
    </div>
  );
}
