'use client';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/**
 * The Keyline orb: a neutral ink sphere with an off-centre highlight (Shadcn Space theme), so a spin still reads.
 * One component everywhere (logo mark, empty states, "Keyline drafted this"), so it always matches.
 * Swap the gradient for the generated PNG/Lottie later without touching screens.
 */
export function Orb({ size = 40, breathe = false, mood = 'calm', className }: { size?: number; breathe?: boolean; mood?: 'calm' | 'thinking' | 'happy'; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      className={cn('inline-block shrink-0 rounded-full', className)}
      style={{
        width: size, height: size,
        background: 'radial-gradient(65% 65% at 30% 28%, #6b7280 0%, #1f2937 45%, #030712 100%)',
        boxShadow: size >= 64 ? 'inset -6px -8px 18px rgb(0 0 0 / .35), inset 6px 6px 14px rgb(255 255 255 / .18)' : undefined,
      }}
      animate={reduce ? undefined
        : mood === 'thinking' ? { rotate: 360, scale: [1, 0.96, 1] }
        : mood === 'happy' ? { scale: [1, 1.18, 0.94, 1.04, 1], y: [0, -6, 0] }
        : breathe ? { scale: [1, 1.04, 1] } : undefined}
      transition={mood === 'thinking' ? { rotate: { duration: 2.4, repeat: Infinity, ease: 'linear' }, scale: { duration: 1.2, repeat: Infinity } }
        : mood === 'happy' ? { duration: 0.7, ease: 'easeOut' }
        : breathe ? { duration: 4, repeat: Infinity, ease: 'easeInOut' } : undefined}
    />
  );
}
