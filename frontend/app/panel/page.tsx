import { redirect } from 'next/navigation';
import { LogoutButton } from '@/components/nav/logout-button';
import { listManagedBusinesses } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';

export default async function PanelHomePage() {
  const session = await requirePanel();
  const [business] = await listManagedBusinesses(session.token);
  if (business) redirect(`/panel/${business.id}`);
  if (session.role === 'admin') redirect('/admin');
  if (session.role === 'business_owner') redirect('/panel/nuevo');

  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-4 px-6 py-16">
      <h1 className="letrero-1">Ya no tienes acceso a un negocio</h1>
      <p className="text-muted-foreground">
        El dueño quitó tu acceso. Si fue un error, pídele una invitación nueva.
      </p>
      <LogoutButton />
    </div>
  );
}
