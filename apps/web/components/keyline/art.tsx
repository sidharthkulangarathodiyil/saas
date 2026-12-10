'use client';
/**
 * 3D icon from public/3d (3dicons.co, CC0), brought to life with code, not AI:
 * pops in with a spring, floats gently, tilts toward the pointer on hover, and the trophy/sparkle get a
 * slow glint. Respects "reduce motion". Falls back to the orb if the file isn't there.
 */
import { useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { Orb } from './orb';

const GLINT = new Set(['trophy', 'sparkle', 'home-coin']);

export function Art3D({ name, size = 96 }: { name: string; size?: number }) {
  const [missing, setMissing] = useState(false);
  const reduce = useReducedMotion();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [14, -14]), { stiffness: 220, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-14, 14]), { stiffness: 220, damping: 18 });
  if (missing) return <Orb size={Math.round(size * 0.66)} breathe />;

  return (
    <motion.div
      className="relative [perspective:600px]" style={{ width: size, height: size }}
      initial={reduce ? false : { scale: 0.6, opacity: 0, y: 12 }} animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.08 }}
      onPointerMove={(e) => { if (reduce) return; const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5); }}
      onPointerLeave={() => { mx.set(0); my.set(0); }}
    >
      <div className="size-full motion-safe:animate-[float_4s_ease-in-out_infinite]">
      <motion.div className="relative size-full" style={reduce ? undefined : { rotateX: rx, rotateY: ry }}
        whileHover={reduce ? undefined : { scale: 1.08 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
        <img src={`/3d/${name}.png`} alt="" width={size} height={size} onError={() => setMissing(true)} draggable={false}
          className="size-full select-none drop-shadow-[0_14px_22px_rgb(59_10_87_/_0.2)]" />
        {GLINT.has(name) && !reduce ? (
          <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{ WebkitMaskImage: `url(/3d/${name}.png)`, maskImage: `url(/3d/${name}.png)`, WebkitMaskSize: 'contain', maskSize: 'contain' }}>
            <span className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-[glint_5s_ease-in-out_infinite]" />
          </span>
        ) : null}
      </motion.div>
      </div>
      <span aria-hidden className="absolute -bottom-2 left-1/2 h-2 w-1/2 -translate-x-1/2 rounded-full bg-ink/10 blur-sm motion-safe:animate-[shadow-pulse_4s_ease-in-out_infinite]" />
    </motion.div>
  );
}
