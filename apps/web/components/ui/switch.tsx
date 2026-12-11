'use client';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

export function Switch({ className, ...p }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root className={cn('inline-flex h-8 w-[52px] shrink-0 items-center rounded-full bg-input p-1 ring-1 ring-inset ring-border transition-colors data-[state=checked]:bg-primary data-[state=checked]:ring-primary', className)} {...p}>
      <SwitchPrimitive.Thumb className="block size-6 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}
