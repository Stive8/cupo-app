import type { Metadata } from 'next';
import { ApiError, apiFetch } from '@/lib/server/api';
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
      <p className="font-heading text-[22px] font-bold text-primary">Cupo</p>
      {invitation ? (
        <>
          <div>
            <h1 className="font-heading text-3xl leading-tight font-semibold tracking-tight">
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
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Este enlace no sirve
          </h1>
          <p className="mt-2 text-muted-foreground">{problem}.</p>
        </div>
      )}
    </div>
  );
}
