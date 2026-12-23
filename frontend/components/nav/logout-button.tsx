'use client';

import { LogOutIcon } from 'lucide-react';
import { Action } from '@/components/kit';
import { goAfterAuth } from '@/lib/safe-redirect';

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  goAfterAuth('/');
}

export function LogoutButton() {
  return (
    <Action variant="secondary" className="min-h-11 gap-2 border border-current bg-transparent px-3.5 text-inherit hover:bg-current/10" onClick={logout}>
      <LogOutIcon className="size-4.5 max-sm:hidden" aria-hidden="true" />
      Cerrar sesión
    </Action>
  );
}
