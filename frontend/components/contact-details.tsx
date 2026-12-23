import { Note } from '@/components/kit';
import { TextLink } from '@/components/info';
import { formatPhone } from '@/lib/format';
import type { Contact } from '@/lib/server/site';

/** Los canales que estén configurados; si no hay ninguno, lo dice. */
export function ContactDetails({ contact }: { contact: Contact }) {
  const { name, city, email, whatsapp } = contact;
  if (!email && !whatsapp) {
    return <Note>Todavía no hemos publicado un canal de contacto.</Note>;
  }
  const rows = [
    ['Responsable', name],
    ['Ciudad', city && `${city}, Colombia`],
    ['WhatsApp', whatsapp && <TextLink href={`https://wa.me/57${whatsapp}`}>{formatPhone(whatsapp)}</TextLink>],
    ['Correo', email && <TextLink href={`mailto:${email}`}>{email}</TextLink>],
  ] as const;
  return (
    <dl className="flex flex-col gap-2 rounded-[14px] bg-accent p-4">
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
}
