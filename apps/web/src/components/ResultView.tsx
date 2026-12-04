import { useMemo } from 'react';
import { buildKit } from '@necro/core';
import type { AutopsyResult } from '@necro/core';
import { Certificate } from './Certificate';
import { Findings } from './Findings';
import { PlanView } from './PlanView';
import { SpecTabs } from './SpecTabs';
import { useToast } from './Toast';
import { download, kitZip } from '../lib';

export type ResultSource = 'live' | 'snapshot' | 'sandbox';

export function ResultView({ r, source, onRerun, rerunning }: { r: AutopsyResult; source: ResultSource; onRerun?: () => void; rerunning?: boolean }) {
  const siteUrl = typeof window === 'undefined' ? '' : window.location.origin;
  const kit = useMemo(() => buildKit(r, siteUrl), [r, siteUrl]);
  const toast = useToast();
  const kitFiles = Object.keys(kit);
  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); toast.show('Link copied'); } catch { toast.show('Copy failed. Copy the address bar instead.'); }
  };
  const getKit = () => {
    const z = kitZip(r, siteUrl);
    download(z.name, z.bytes);
    toast.show(`${z.name} downloaded (${z.files} files)`);
  };
  return (
    <div>
      {source === 'snapshot' && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber/30 bg-amber/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-bone/90">A featured autopsy, taken {r.generatedAt.slice(0, 10)}. It loads instantly even when GitHub rate-limits live runs.</p>
          {onRerun && (
            <button type="button" onClick={onRerun} disabled={rerunning} className="shrink-0 rounded-md border border-amber/60 px-4 py-1.5 text-amber hover:bg-amber/10 disabled:opacity-50">
              {rerunning ? 'Re-running…' : 'Re-run autopsy live'}
            </button>
          )}
        </div>
      )}
      <Certificate r={r} />

      <section aria-labelledby="kit-h" className="mt-8 flex flex-col gap-4 rounded-2xl border border-bone/10 bg-charcoal/60 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="kit-h" className="font-display text-2xl font-semibold">Resurrection kit</h2>
          <p className="mt-1 text-sm text-ash">{kitFiles.length} files: a Kiro spec, a steering file, a verify hook{kit['.github/workflows/necromancer-ci.yml'] ? ', a CI workflow' : ''} and RESURRECTION.md. Unzip it at the repo root and open the folder in Kiro.</p>
        </div>
        <div className="flex shrink-0 gap-3">
          <button type="button" onClick={getKit} className="rounded-md bg-amber px-5 py-2.5 font-semibold text-obsidian hover:brightness-110">Download kit (.zip)</button>
          {source !== 'sandbox' && <button type="button" onClick={share} className="rounded-md border border-bone/25 px-4 py-2.5 text-bone hover:border-amber hover:text-amber">Share</button>}
        </div>
      </section>

      <Findings findings={r.findings} />
      <PlanView plan={r.plan} />
      <SpecTabs r={r} kit={kit} siteUrl={siteUrl} onCopied={toast.show} />

      {r.warnings.length > 0 && (
        <details className="mt-10 rounded-xl border border-bone/10 p-4 text-sm text-ash">
          <summary className="cursor-pointer text-bone/80">Notes from the underworld ({r.warnings.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{r.warnings.map((w, i) => <li key={i}><span className="font-mono">{w.source}</span> {w.ref}: {w.message}</li>)}</ul>
        </details>
      )}
      {toast.node}
    </div>
  );
}
