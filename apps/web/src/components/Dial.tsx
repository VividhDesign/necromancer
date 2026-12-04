import { useEffect, useState } from 'react';
import type { DeathLabel } from '@necro/core';
import { LABEL_STROKE } from '../lib';

const R = 52;
const C = 2 * Math.PI * R;

/** Death score dial: 0 = alive, 100 = dead. The ring fills with death. */
export function Dial({ score, label, caption = 'Death score' }: { score: number; label: DeathLabel; caption?: string }) {
  const [shown, setShown] = useState(() =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? score : 0);
  useEffect(() => {
    // a timer, not requestAnimationFrame: rAF never fires in headless or throttled renderers, which left the ring empty
    const id = setTimeout(() => setShown(score), 30);
    return () => clearTimeout(id);
  }, [score]);
  const color = LABEL_STROKE[label];
  return (
    <figure className="flex flex-col items-center" aria-label={`${caption} ${score} out of 100: ${label}`}>
      <svg viewBox="0 0 120 120" className="h-44 w-44" role="img" aria-hidden="true">
        <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(232,226,208,0.08)" strokeWidth="9" />
        <circle
          cx="60" cy="60" r={R} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - shown / 100)} transform="rotate(-90 60 60)"
          className="dial-ring" style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.2,0.7,0.2,1), stroke 1.2s' }}
        />
        <text x="60" y="64" textAnchor="middle" fill="#E8E2D0" fontSize="34" fontFamily="Cormorant Garamond, Georgia, serif" fontWeight="600">{score}</text>
        <text x="60" y="82" textAnchor="middle" fill="#9C968A" fontSize="8" letterSpacing="1.5" fontFamily="Inter, sans-serif">/ 100</text>
      </svg>
      <figcaption className="mt-1 text-center">
        <span className="block text-xs uppercase tracking-[0.2em] text-ash">{caption}</span>
        <span className="font-display text-2xl font-semibold" style={{ color }}>{label}</span>
      </figcaption>
    </figure>
  );
}
