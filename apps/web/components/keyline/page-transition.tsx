'use client';
/** Every route change: the new page fades and rises 8px (280ms). Respects "reduce motion". Used by each group's template.tsx. */
import { motion, useReducedMotion } from 'motion/react';
import { EASE } from './motion';

export function PageTransition({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: EASE }}>
      {children}
    </motion.div>
  );
}
