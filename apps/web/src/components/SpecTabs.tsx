import { useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { renderSpec, slugOf } from '@necro/core';
import type { AutopsyResult, KitFiles } from '@necro/core';

export function SpecTabs({ r, kit, siteUrl, onCopied }: { r: AutopsyResult; kit: KitFiles; siteUrl: string; onCopied: (msg: string) => void }) {
  const spec = useMemo(() => renderSpec(r, siteUrl), [r, siteUrl]);
  const dir = `.kiro/specs/resurrect-${slugOf(r.repo)}`;
  const tabs = [
    { name: 'requirements.md', path: `${dir}/requirements.md`, body: spec.requirements },
    { name: 'design.md', path: `${dir}/design.md`, body: spec.design },
    { name: 'tasks.md', path: `${dir}/tasks.md`, body: spec.tasks },
    { name: 'RESURRECTION.md', path: 'RESURRECTION.md', body: kit['RESURRECTION.md'] ?? '' },
  ];
  const [sel, setSel] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const base = useId();
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    let n = sel;
    if (e.key === 'ArrowRight') n = (sel + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') n = (sel - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    else return;
    e.preventDefault();
    setSel(n);
    refs.current[n]?.focus();
  };
  const cur = tabs[sel]!;
  const copy = async () => {
    try { await navigator.clipboard.writeText(cur.body); onCopied(`${cur.name} copied`); } catch { onCopied('Copy failed. Select the text instead.'); }
  };
  return (
    <section aria-labelledby="spec-h" className="mt-12">
      <h2 id="spec-h" className="font-display text-3xl font-semibold">The Kiro spec</h2>
      <p className="mt-2 text-sm text-ash">Requirements in EARS form, a design, and tasks that trace back to every finding. Open it in Kiro and run the tasks one by one.</p>
      <div className="mt-5 rounded-xl border border-bone/10 bg-charcoal/70">
        <div role="tablist" aria-label="Spec files" onKeyDown={onKey} className="flex flex-wrap gap-1 border-b border-bone/10 p-2">
          {tabs.map((t, i) => (
            <button key={t.name} ref={(el) => { refs.current[i] = el; }} role="tab" type="button" id={`${base}-tab-${i}`}
              aria-selected={sel === i} aria-controls={`${base}-panel`} tabIndex={sel === i ? 0 : -1} onClick={() => setSel(i)}
              className={`rounded-md px-3 py-1.5 font-mono text-sm ${sel === i ? 'bg-amber/15 text-amber' : 'text-ash hover:text-bone'}`}>
              {t.name}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${sel}`} tabIndex={0} className="relative">
          <div className="flex items-center justify-between gap-2 px-4 pt-3 text-xs text-ash">
            <span className="truncate font-mono">{cur.path}</span>
            <button type="button" onClick={copy} className="shrink-0 rounded border border-bone/20 px-2 py-1 hover:border-amber hover:text-amber">Copy</button>
          </div>
          <pre className="spec max-h-[32rem] overflow-auto p-4 font-mono text-[13px] leading-relaxed text-bone/90">{cur.body}</pre>
        </div>
      </div>
    </section>
  );
}
