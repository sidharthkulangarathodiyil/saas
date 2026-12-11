'use client';

import { useFormStatus } from 'react-dom';

export function SavePreference() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="min-h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-wait disabled:opacity-70 sm:w-auto">
      {pending ? 'Saving…' : 'Save preference'}
    </button>
  );
}
