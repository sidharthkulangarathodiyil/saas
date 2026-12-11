'use client';
import { Printer } from 'lucide-react';

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()}
      className="inline-flex h-10 items-center gap-2 rounded-md bg-card px-4 text-sm font-medium shadow-xs ring-1 ring-inset ring-border transition-colors hover:bg-muted">
      <Printer className="size-4" />Print</button>
  );
}
