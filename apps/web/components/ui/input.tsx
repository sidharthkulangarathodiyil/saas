import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn('h-14 w-full rounded-md border-[1.5px] border-border bg-card px-4 text-base placeholder:text-muted-foreground focus-visible:border-ring', className)} {...p} />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn('w-full rounded-md border-[1.5px] border-border bg-card p-4 text-base placeholder:text-muted-foreground focus-visible:border-ring', className)} {...p} />
));
Textarea.displayName = 'Textarea';

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {children}
      {hint && !error ? <span className="text-[13px] font-normal text-muted-foreground">{hint}</span> : null}
      {error ? <span role="alert" className="text-[13px] font-normal text-destructive">{error}</span> : null}
    </label>
  );
}
