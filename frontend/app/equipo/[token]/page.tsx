import type { Metadata } from 'next';
import { ApiError, apiFetch } from '@/lib/server/api';
import { Mark } from '@/components/nav/logo';
import { AcceptForm } from './accept-form';

export const metadata: Metadata = {
  title: 'Invitación | Cupo',
  // El enlace es la llave de acceso: no debe viajar a otros sitios ni aparecer en buscadores.
  referrer: 'no-referrer',
  robots: { index: false },
};

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let invitation: { name: string; businessName: string } | null = null;
  let problem = '';
  try {
    invitation = await apiFetch(`/team/invitations/${encodeURIComponent(token)}`);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    problem = error.message;
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-6 py-8">
      <p className="letrero flex items-center gap-2 text-[32px] leading-none text-primary [--hueco:var(--cupo)]">
        <Mark className="size-7" />
        Cupo
      </p>
      {invitation ? (
        <>
          <div>
            <h1 className="letrero-1">
              Hola, {invitation.name}. Maneja la agenda de {invitation.businessName}
            </h1>
            <p className="mt-2 text-muted-foreground">
              Escribe tu correo y crea una contraseña. Con eso vuelves a entrar cuando quieras.
            </p>
          </div>
          <AcceptForm token={token} />
        </>
      ) : (
        <div>
          <h1 className="letrero-1">
            Este enlace no sirve
          </h1>
          <p className="mt-2 text-muted-foreground">{problem}.</p>
        </div>
      )}
    </div>
  );
}
