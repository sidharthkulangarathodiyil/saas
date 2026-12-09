'use client';
import { LogOut } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';

export function SignOutButton() {
  return (
    <Button variant="secondary" size="md" onClick={() => authClient.signOut({ fetchOptions: { onSuccess: () => { window.location.href = '/sign-in'; } } })}>
      <LogOut />Sign out
    </Button>
  );
}
