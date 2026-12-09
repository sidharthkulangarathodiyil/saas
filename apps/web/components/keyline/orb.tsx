'use client';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/**
 * The Keyline orb: magenta core, orange from the lower left, violet from the upper right.
 * One component everywhere (logo mark, empty states, "Keyline drafted this"), so it always matches.
 * Swap the gradient for the generated PNG/Lottie later without touching screens.
 */
export function Orb({ size = 40, breathe = false, className }: { size?: number; breathe?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      className={cn('inline-block shrink-0 rounded-full', className)}
      style={{
        width: size, height: size,
        background: 'radial-gradient(55% 55% at 28% 78%, rgb(255 138 61 / .95) 0%, rgb(255 107 44 / 0) 100%), radial-gradient(60% 60% at 82% 30%, rgb(109 63 242 / .95) 0%, rgb(109 63 242 / 0) 100%), radial-gradient(70% 70% at 50% 45%, #e6007e 0%, #b8006a 100%)',
        boxShadow: size >= 64 ? 'inset -8px -10px 22px rgb(59 10 87 / .35), inset 8px 8px 18px rgb(255 255 255 / .35)' : undefined,
      }}
      animate={breathe && !reduce ? { scale: [1, 1.04, 1] } : undefined}
      transition={breathe ? { duration: 4, repeat: Infinity, ease: 'easeInOut' } : undefined}
    />
  );
}
