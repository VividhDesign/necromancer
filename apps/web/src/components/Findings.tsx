import { useState } from 'react';
import type { Finding, FindingSeverity } from '@necro/core';

const ORDER: FindingSeverity[] = ['critical', 'high', 'medium', 'low', 'info'];
export const SEV_CLS: Record<FindingSeverity, string> = {
  critical: 'bg-crimson text-bone border-crimson',
  high: 'border-crimson-text/70 text-crimson-text',
  medium: 'border-amber/70 text-amber',
  low: 'border-ash/60 text-ash',
  info: 'border-bone/20 text-ash',
};
export const Chip = ({ s }: { s: FindingSeverity }) => (
  <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${SEV_CLS[s]}`}>{s}</span>
);

const LIMIT = 10;

export function Findings({ findings }: { findings: Finding[] }) {
  const [all, setAll] = useState(false);
  const sorted = [...findings].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  const counts = ORDER.map((s) => ({ s, n: findings.filter((f) => f.severity === s).length })).filter((x) => x.n > 0);
  const shown = all ? sorted : sorted.slice(0, LIMIT);
  return (
    <section aria-labelledby="findings-h" className="mt-12">
      <h2 id="findings-h" className="font-display text-3xl font-semibold">Autopsy findings</h2>
      {findings.length === 0 ? <p className="mt-3 text-ash">Nothing wrong found. A healthy body.</p> : (
        <>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ash">
            {findings.length} findings:
            {counts.map(({ s, n }) => <span key={s} className="flex items-center gap-1"><Chip s={s} /> {n}</span>)}
          </p>
          <ul className="mt-5 divide-y divide-bone/10 rounded-xl border border-bone/10 bg-charcoal/60">
            {shown.map((f) => (
              <li key={f.id} className="p-4">
                <div className="flex flex-wrap items-baseline gap-2">
                  <Chip s={f.severity} />
                  <span className="font-medium text-bone">{f.title}</span>
                </div>
                <p className="mt-1 text-sm text-ash">{f.detail}</p>
                {f.evidence.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
                    {f.evidence.map((e) => e.ref.startsWith('https://')
                      ? <a key={e.ref} href={e.ref} rel="noreferrer" className="text-amber/80 underline decoration-amber/30 hover:text-amber">{e.source}</a>
                      : <span key={e.ref} className="font-mono text-ash">{e.source}: {e.ref}</span>)}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {sorted.length > LIMIT && (
            <button type="button" onClick={() => setAll(!all)} className="mt-3 text-sm text-amber hover:underline" aria-expanded={all}>
              {all ? 'Show fewer' : `Show all ${sorted.length} findings`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
