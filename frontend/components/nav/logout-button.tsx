'use client';

import { Button } from '@/components/ui/button';
import { goAfterAuth } from '@/lib/safe-redirect';

export function LogoutButton() {
  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    goAfterAuth('/');
  }

  return (
    <Button variant="outline" className="h-11" onClick={handleLogout}>
      Cerrar sesión
    </Button>
  );
}
