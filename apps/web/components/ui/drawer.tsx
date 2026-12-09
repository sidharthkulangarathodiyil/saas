'use client';
/** Phone-native bottom sheet (Vaul): drag to close, springs like iOS. Use for after-call, save search, quick actions. */
import { Drawer as V } from 'vaul';
import { cn } from '@/lib/utils';

export const Drawer = V.Root;
export const DrawerTrigger = V.Trigger;
export const DrawerClose = V.Close;

export function DrawerContent({ title, description, className, children }: { title: string; description?: string; className?: string; children: React.ReactNode }) {
  return (
    <V.Portal>
      <V.Overlay className="fixed inset-0 z-40 bg-foreground/35" />
      <V.Content className={cn('fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] max-w-lg flex-col rounded-t-xl bg-card px-6 pb-8 pt-3 shadow-lift outline-none', className)}>
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-border" aria-hidden />
        <V.Title className="text-xl font-semibold">{title}</V.Title>
        {description ? <V.Description className="mt-1 text-[15px] text-muted-foreground">{description}</V.Description> : null}
        <div className="mt-4 overflow-y-auto">{children}</div>
      </V.Content>
    </V.Portal>
  );
}
