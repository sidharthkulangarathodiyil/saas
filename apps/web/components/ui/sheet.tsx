'use client';
import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Side sheet on desktop, bottom sheet on phones. Used for after-call, composer, add someone. */
export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

export function SheetContent({ title, description, className, children }: { title: string; description?: string; className?: string; children: React.ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/35 data-[state=open]:animate-in data-[state=open]:fade-in" />
      <Dialog.Content className={cn(
        'fixed z-50 flex flex-col gap-4 bg-card p-6 shadow-lift outline-none',
        'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-xl md:inset-y-4 md:right-4 md:left-auto md:bottom-4 md:w-[460px] md:max-h-none md:rounded-xl',
        className)}>
        <div className="flex items-start justify-between gap-4">
          <div><Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
            {description ? <Dialog.Description className="mt-1 text-[15px] text-muted-foreground">{description}</Dialog.Description> : null}</div>
          <Dialog.Close className="rounded-sm p-1 text-muted-foreground hover:bg-secondary" aria-label="Close"><X className="size-5" /></Dialog.Close>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
