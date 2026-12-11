import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/** One `primary` per screen (Easy-UX rule 1). Everything else is `secondary`, `ghost` or `link`. */
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-[background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground shadow-xs hover:bg-[var(--primary-hover)]',
        secondary: 'bg-card text-foreground shadow-xs ring-1 ring-inset ring-border hover:bg-muted',
        dark: 'bg-foreground text-background hover:bg-foreground/90',
        ghost: 'text-foreground hover:bg-muted',
        link: 'text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground',
        danger: 'bg-destructive text-white hover:bg-destructive/90',
      },
      size: {
        lg: 'h-11 px-6 text-[15px]',              // main actions, 44px
        md: 'h-10 px-4 text-sm',                  // secondary actions, 40px
        sm: 'h-9 px-3 text-sm',
        icon: 'size-10',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { asChild?: boolean }

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, block, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button';
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size, block }), className)} {...props} />;
});
Button.displayName = 'Button';
export { buttonVariants };
