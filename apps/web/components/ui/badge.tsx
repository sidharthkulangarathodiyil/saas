import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/** Plain-language status pills: "Can email ✓", "Paused", "Waiting 3 days". */
const badgeVariants = cva('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium', {
  variants: {
    tone: {
      neutral: 'bg-secondary text-muted-foreground',
      success: 'bg-success-soft text-success',
      warning: 'bg-warning-soft text-warning',
      danger: 'bg-danger-soft text-destructive',
      brand: 'bg-primary text-primary-foreground',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export function Badge({ className, tone, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...p} />;
}
