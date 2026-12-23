import type { ReactNode } from 'react';
import { Logo } from '@/components/nav/logo';
import { AccountMenu } from '@/components/panel/account-menu';
import { PanelNav } from '@/components/panel/panel-nav';
import { PublishNotice } from '@/components/panel/publish-notice';
import { PremiumNotice, PremiumProvider } from '@/components/panel/premium';
import { WhatsAppProvider } from '@/components/whatsapp-provider';
import { sendsWhatsApp } from '@/lib/server/channels';
import { getManagedBusiness, listManagedBusinesses } from '@/lib/server/businesses';
import { requirePanel } from '@/lib/server/session';

export default async function BusinessPanelLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { token } = await requirePanel();
  const business = await getManagedBusiness(token, businessId);
  const businesses = await listManagedBusinesses(token);

  return (
    <div className="flex min-h-dvh flex-col [--raya:var(--cupo)] lg:flex-row">
      {/* Arriba en el celular; a un lado en el computador, para dejarle todo el ancho a la agenda. */}
      <header className="bg-foreground text-white lg:sticky lg:top-0 lg:h-dvh lg:w-59 lg:shrink-0">
        <div className="flex min-h-16 items-stretch gap-6 px-5 lg:h-full lg:flex-col lg:gap-5 lg:px-3.5 lg:py-5">
          <div className="flex items-center lg:px-2">
            <Logo href={`/panel/${business.id}`} />
          </div>
          <PanelNav businessId={business.id} isOwner={business.isOwner} />
          <div className="ml-auto flex min-w-0 items-center lg:mt-auto lg:ml-0">
            <AccountMenu
              current={{
                id: business.id,
                name: business.name,
                isPublished: business.status === 'active',
              }}
              isOwner={business.isOwner}
              businesses={businesses.map(({ id, name }) => ({ id, name }))}
            />
          </div>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-[1180px] min-w-0 flex-1 flex-col gap-5 px-5 pt-6 pb-10 lg:px-8 lg:pt-8">
        {business.status !== 'active' && <PublishNotice business={business} />}
        {business.isOwner && business.premiumUntil && (
          <PremiumNotice
            businessId={business.id}
            until={business.premiumUntil}
            now={new Date().toISOString()}
          />
        )}
        <WhatsAppProvider value={await sendsWhatsApp()}>
          <PremiumProvider
            businessId={business.id}
            isOwner={business.isOwner}
            isPremium={business.premiumUntil !== null}
          >
            {children}
          </PremiumProvider>
        </WhatsAppProvider>
      </div>
      <PanelNav businessId={business.id} isOwner={business.isOwner} bottom />
    </div>
  );
}
