import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getChannels } from '@/lib/server/channels';
import { CodeLogin } from './code-login';

export const metadata: Metadata = { title: 'Entra a tus reservas | Reservanza' };

export default async function CodeLoginPage() {
  const { codes } = await getChannels();
  return (
    <div className="mx-auto max-w-md px-5 py-10">
      <Suspense>
        <CodeLogin channel={codes} />
      </Suspense>
    </div>
  );
}
