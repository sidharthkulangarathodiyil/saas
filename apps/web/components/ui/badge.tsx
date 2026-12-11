import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/** Plain-language status pills: "Can email ✓", "Paused", "Waiting 3 days". */
const badgeVariants = cva('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', {
  variants: {
    tone: {
      neutral: 'bg-muted text-muted-foreground ring-border',
      success: 'bg-success-soft text-success ring-success/20',
      warning: 'bg-warning-soft text-warning ring-warning/20',
      danger: 'bg-danger-soft text-destructive ring-destructive/20',
      brand: 'bg-primary text-primary-foreground ring-primary',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export function Badge({ className, tone, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...p} />;
}
