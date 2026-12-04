import { useEffect, useState } from 'react';

export function Loader({ target, lines }: { target: string; lines?: string[] }) {
  const all = lines ?? [
    `Exhuming ${target} from GitHub…`,
    'Reading the package.json…',
    'Asking npm what became of each dependency…',
    'Consulting OSV.dev about old wounds…',
    'Checking the Node.js release calendar…',
    'Writing the death certificate…',
  ];
  const [n, setN] = useState(1);
  useEffect(() => {
    if (n >= all.length) return;
    const t = setTimeout(() => setN(n + 1), 900);
    return () => clearTimeout(t);
  }, [n, all.length]);
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-xl py-16">
      <p className="flicker text-center font-display text-4xl text-amber">The ritual has begun</p>
      <ul className="mt-8 space-y-2 font-mono text-sm text-ash">
        {all.slice(0, n).map((l, i) => (
          <li key={l} className="loader-line flex gap-3">
            <span className={i === n - 1 ? 'text-amber' : 'text-bone/40'} aria-hidden="true">{i === n - 1 ? '✦' : '✓'}</span>{l}
          </li>
        ))}
      </ul>
    </div>
  );
}
