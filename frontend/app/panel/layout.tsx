import type { ReactNode } from 'react';
import { requirePanel } from '@/lib/server/session';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  await requirePanel();
  return children;
}
