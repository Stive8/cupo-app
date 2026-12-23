import type { ReactNode } from 'react';
import Link from 'next/link';
import { BusinessSwitcher } from '@/components/panel/business-switcher';
import { PanelNav } from '@/components/panel/panel-nav';
import { PublishNotice } from '@/components/panel/publish-notice';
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
    <div className="flex min-h-dvh flex-col">
      <header className="flex min-h-16 items-center gap-6 border-b px-6">
        <Link href="/panel" className="font-heading text-[22px] font-bold text-primary">
          Cupo
        </Link>
        <PanelNav businessId={business.id} isOwner={business.isOwner} />
        {businesses.length > 1 ? (
          <BusinessSwitcher
            current={business.id}
            businesses={businesses.map(({ id, name }) => ({ id, name }))}
          />
        ) : (
          <span className="ml-auto min-w-0 truncate font-semibold">{business.name}</span>
        )}
      </header>
      <div className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-5 px-5 pt-6 pb-10">
        {business.status !== 'active' && <PublishNotice business={business} />}
        <WhatsAppProvider value={await sendsWhatsApp()}>{children}</WhatsAppProvider>
      </div>
      <PanelNav businessId={business.id} isOwner={business.isOwner} bottom />
    </div>
  );
}
