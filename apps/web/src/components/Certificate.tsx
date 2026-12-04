import { useState } from 'react';
import type { AutopsyResult, ScoreFactors } from '@necro/core';
import { Dial } from './Dial';
import { Seal } from './Seal';
import { fmtDate } from '../lib';

const FACTOR_NAMES: Record<keyof ScoreFactors, string> = {
  vulns: 'Known vulnerabilities', deprecated: 'Deprecated packages', majors: 'Major versions behind',
  runtime: 'Node runtime', tooling: 'CI and lockfile', stale: 'Time since last commit', archived: 'Archived',
};

function CopyBadgeButton({ repo }: { repo: string }) {
  const [copied, setCopied] = useState(false);

  function handleClick() {
    const origin = window.location.origin;
    const markdown = `[![Necromancer](${origin}/api/badge?repo=${repo})](${origin}/autopsy/${repo})`;
    navigator.clipboard.writeText(markdown).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      // silent — do not update state
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="mt-3 rounded-md border border-bone/30 px-4 py-2 text-sm font-semibold text-bone/80 hover:border-bone/60 hover:text-bone transition-colors"
    >
      {copied ? 'Copied!' : 'Copy badge'}
    </button>
  );
}

function Alive() {
  const word = "IT'S ALIVE!";
  return (
    <p className="alive font-display text-5xl font-bold tracking-wider text-amber sm:text-6xl" aria-label="It's alive!">
      {word.split('').map((ch, i) => (
        <span key={i} aria-hidden="true" style={{ animationDelay: `${0.15 + i * 0.08}s` }}>{ch === ' ' ? ' ' : ch}</span>
      ))}
    </p>
  );
}

export function Certificate({ r }: { r: AutopsyResult }) {
  const c = r.certificate;
  const [raised, setRaised] = useState(false);
  const isRepo = r.repo !== 'sandbox';
  const factors = (Object.keys(FACTOR_NAMES) as (keyof ScoreFactors)[])
    .map((k) => ({ k, v: c.factors[k] }))
    .filter((f) => f.v > 0)
    .sort((a, b) => b.v - a.v);
  return (
    <section aria-labelledby="cert-h" className="relative overflow-hidden rounded-2xl border border-amber/25 bg-charcoal/90 p-6 shadow-2xl sm:p-10">
      <div className="pointer-events-none absolute inset-3 rounded-xl border border-bone/5" aria-hidden="true" />
      <p className="text-xs uppercase tracking-[0.35em] text-amber/80">Certificate of death</p>
      <h1 id="cert-h" className="mt-2 break-all font-display text-4xl font-semibold text-bone sm:text-5xl">
        {isRepo ? <a href={`https://github.com/${r.repo}`} className="hover:text-amber" rel="noreferrer">{r.repo}</a> : 'Your package.json'}
      </h1>

      <div className="mt-8 grid gap-8 md:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center gap-4">
          <Dial score={raised ? c.projectedScore : c.score} label={raised ? c.projectedLabel : c.label} caption={raised ? 'After the plan' : 'Death score'} />
        </div>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <div><dt className="text-xs uppercase tracking-widest text-ash">Born</dt><dd className="font-display text-xl">{c.born ? fmtDate(c.born) : 'Unknown'}</dd></div>
          <div><dt className="text-xs uppercase tracking-widest text-ash">Last breath</dt><dd className="font-display text-xl">{c.lastBreath ? fmtDate(c.lastBreath) : 'Unknown'}</dd></div>
          <div className="sm:col-span-2"><dt className="text-xs uppercase tracking-widest text-ash">Cause of death</dt><dd className="font-display text-2xl text-crimson-text">{c.causeOfDeath}</dd></div>
          {c.contributing.length > 0 && (
            <div className="sm:col-span-2"><dt className="text-xs uppercase tracking-widest text-ash">Contributing factors</dt>
              <dd><ul className="mt-1 list-disc space-y-0.5 pl-5 text-bone/90">{c.contributing.map((x) => <li key={x}>{x}</li>)}</ul></dd></div>
          )}
          <div className="sm:col-span-2"><dt className="sr-only">Obituary</dt><dd className="border-l-2 border-amber/40 pl-4 font-display text-xl italic text-bone/85">{c.obituary}</dd></div>
        </dl>
      </div>

      {factors.length > 0 && (
        <div className="mt-8">
          <h2 className="text-xs uppercase tracking-[0.25em] text-ash">What is killing it</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {factors.map(({ k, v }) => (
              <li key={k} className="flex items-center gap-3 text-sm">
                <span className="w-44 shrink-0 text-bone/80">{FACTOR_NAMES[k]}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded bg-bone/10" aria-hidden="true">
                  <span className="block h-full rounded bg-crimson-text/80" style={{ width: `${Math.round(v * 100)}%` }} />
                </span>
                <span className="w-10 text-right font-mono text-xs text-ash">{Math.round(v * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-10 flex flex-col items-start justify-between gap-6 border-t border-bone/10 pt-6 sm:flex-row sm:items-center">
        <div aria-live="polite">
          {!raised ? (
            <>
              <p className="text-ash">Follow the resurrection plan below and the death score drops from <strong className="text-bone">{c.score}</strong> to <strong className="text-amber">{c.projectedScore}</strong>.</p>
              <button type="button" onClick={() => setRaised(true)}
                className="mt-3 rounded-md bg-amber px-5 py-2.5 font-semibold text-obsidian shadow-[0_0_24px_rgba(224,163,58,0.35)] hover:brightness-110">
                Raise the dead
              </button>
            </>
          ) : c.projectedLabel === 'Alive' ? (
            <><Alive /><p className="mt-2 text-ash">Projected after every step of the plan: {c.score} → {c.projectedScore}.</p></>
          ) : (
            <><p className="font-display text-4xl font-semibold text-amber">It stirs.</p><p className="mt-2 text-ash">Projected after the plan: {c.score} → {c.projectedScore} ({c.projectedLabel}). The quarantined packages need a human decision.</p></>
          )}
        </div>
        <Seal />
        {isRepo && <CopyBadgeButton repo={r.repo} />}
      </div>
    </section>
  );
}
