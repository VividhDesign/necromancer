export function Seal({ label = 'NECROMANCER · CORONER OF CODE · KIROWEEN 2026 · ' }: { label?: string }) {
  return (
    <svg viewBox="0 0 120 120" className="seal-glow h-24 w-24" aria-hidden="true">
      <defs>
        <path id="seal-ring" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
      </defs>
      <circle cx="60" cy="60" r="56" fill="#3a1a12" stroke="#E0A33A" strokeOpacity="0.5" strokeWidth="2" />
      <circle cx="60" cy="60" r="34" fill="none" stroke="#E0A33A" strokeOpacity="0.45" strokeWidth="1" />
      <text fill="#E0A33A" fillOpacity="0.85" fontSize="8.4" letterSpacing="1.6" fontFamily="Inter, sans-serif" fontWeight="600">
        <textPath href="#seal-ring">{label}</textPath>
      </text>
      <path d="M48 76V58a12 12 0 0 1 24 0v18z" fill="none" stroke="#E0A33A" strokeWidth="2" />
      <path d="M60 56v14M54 62h12" stroke="#E8E2D0" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
