'use client';

import { useState, type FormEvent } from 'react';
import { inviteMember, removeMember } from '@/app/panel/actions';
import { Action, actionClass, ErrorText, SectionTitle, TextField } from '@/components/kit';
import { Sheet } from '@/components/sheet';
import { SummaryRow } from '@/components/wizard/steps';
import type { TeamMember } from '@/lib/types/api';
import { notify, useSubmit } from './use-submit';

/** Quién más puede manejar la agenda. */
export function Team({
  businessId,
  businessName,
  members,
}: {
  businessId: string;
  businessName: string;
  members: TeamMember[];
}) {
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<TeamMember | null>(null);

  return (
    <section className="mt-3">
      <SectionTitle>Personas con acceso</SectionTitle>
      <p className="pt-2.5 text-muted-foreground">
        Tu encargado puede manejar la agenda, cobrar y cambiar los datos del negocio. No ve las
        cuentas.
      </p>
      <div className="max-w-[680px]">
        {members.map((member) => (
          <SummaryRow
            key={member.id}
            title={member.name}
            value={member.email ?? 'Aún no abre la invitación'}
          >
            <Action
              variant="link"
              aria-label={`Quitar a ${member.name}`}
              onClick={() => setRemoving(member)}
            >
              Quitar
            </Action>
          </SummaryRow>
        ))}
        <Action variant="secondary" className="mt-4" onClick={() => setInviting(true)}>
          Dar acceso a un encargado
        </Action>
      </div>
      {inviting && (
        <InviteSheet
          businessId={businessId}
          businessName={businessName}
          onClose={() => setInviting(false)}
        />
      )}
      {removing && <RemoveSheet member={removing} onClose={() => setRemoving(null)} />}
    </section>
  );
}

function InviteSheet({
  businessId,
  businessName,
  onClose,
}: {
  businessId: string;
  businessName: string;
  onClose: () => void;
}) {
  const { pending, error, setError, submit } = useSubmit();
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);

  function invite(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe el nombre de tu encargado.');
    submit(
      () => inviteMember(businessId, name),
      ({ token }) => setLink(`${window.location.origin}/equipo/${token}`),
    );
  }

  if (!link) {
    return (
      <Sheet title="Dar acceso" description="Le envías un enlace y crea su clave" onClose={onClose}>
        <form onSubmit={invite} className="flex flex-col gap-4.5">
          <TextField
            label="¿Cómo se llama?"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError('');
            }}
            placeholder="Ej.: Kevin Rojas"
            autoComplete="off"
            maxLength={120}
          />
          <ErrorText>{error}</ErrorText>
          <Action type="submit" disabled={pending}>
            {pending ? 'Creando…' : 'Crear enlace'}
          </Action>
        </form>
      </Sheet>
    );
  }

  const message = `Hola, ${name.trim()}. Con este enlace entras a manejar la agenda de ${businessName}: ${link}`;
  return (
    <Sheet
      title={`Envíale este enlace a ${name.trim()}`}
      description="Sirve una sola vez y vence en 7 días"
      onClose={onClose}
    >
      <TextField
        label="Enlace"
        hideLabel
        readOnly
        value={link}
        onFocus={(event) => event.target.select()}
        className="text-[15px]"
      />
      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noreferrer"
        className={actionClass('primary')}
      >
        Enviar por WhatsApp
      </a>
      {/* El portapapeles solo existe en páginas https; sin él queda el campo para copiar a mano. */}
      {navigator.clipboard && (
        <Action
          variant="secondary"
          onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}
        >
          {copied ? 'Enlace copiado' : 'Copiar enlace'}
        </Action>
      )}
      <p className="text-[15px] text-muted-foreground">
        Guárdalo ahora: por seguridad no lo volvemos a mostrar. Si se pierde, quita el acceso y
        crea otro.
      </p>
    </Sheet>
  );
}

function RemoveSheet({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const { pending, error, submit } = useSubmit();
  return (
    <Sheet title={`Quitar a ${member.name}`} onClose={onClose}>
      <p>
        {member.email
          ? 'Deja de ver la agenda de inmediato. Lo que ya anotó se conserva.'
          : 'El enlace que le enviaste deja de servir.'}
      </p>
      <ErrorText>{error}</ErrorText>
      <Action
        variant="danger"
        disabled={pending}
        onClick={() =>
          submit(
            () => removeMember(member.id),
            () => {
              onClose();
              notify('Acceso quitado');
            },
          )
        }
      >
        Quitar acceso
      </Action>
      <Action variant="secondary" disabled={pending} onClick={onClose}>
        Conservar acceso
      </Action>
    </Sheet>
  );
}
