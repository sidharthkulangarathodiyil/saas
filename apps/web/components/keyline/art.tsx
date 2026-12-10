'use client';
import { useState } from 'react';
import { Orb } from './orb';

/** 3D icon from public/3d (3dicons.co, CC0). Falls back to the orb if the file isn't there yet. */
export function Art3D({ name, size = 96 }: { name: string; size?: number }) {
  const [missing, setMissing] = useState(false);
  if (missing) return <Orb size={Math.round(size * 0.66)} breathe />;
  return <img src={`/3d/${name}.png`} alt="" width={size} height={size} onError={() => setMissing(true)}
    className="drop-shadow-[0_12px_20px_rgb(59_10_87_/_0.18)] motion-safe:animate-[float_4s_ease-in-out_infinite]" style={{ width: size, height: size }} />;
}
