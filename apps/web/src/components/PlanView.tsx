import { PHASES } from '@necro/core';
import type { Plan, Step } from '@necro/core';
import type { ReactNode } from 'react';

export const PHASE_SUB = [
  'Runtime, CI and lockfile',
  'Remove dead packages and patch known vulnerabilities',
  'Upgrades within the same release line',
  'Upgrades across breaking releases, one at a time',
  'Build, test, and run the autopsy again',
];

const Code = ({ children }: { children: ReactNode }) => <code className="rounded bg-obsidian px-1 py-0.5 font-mono text-[13px] text-bone">{children}</code>;

function ActionText({ s }: { s: Step }) {
  const a = s.action;
  switch (a.type) {
    case 'set-runtime': return <>Set Node {a.from ? <><Code>{a.from}</Code> → </> : 'to '}<Code>{a.to}</Code> LTS</>;
    case 'replace-ci': return <>Replace {a.from === 'travis' ? 'Travis CI' : 'no CI'} with GitHub Actions</>;
    case 'add-lockfile': return <>Add a <Code>package-lock.json</Code></>;
    case 'replace': return <>Replace <Code>{a.dep}</Code> with <Code>{a.with}@{a.withVersion}</Code></>;
    case 'remove': return <>Remove <Code>{a.dep}</Code></>;
    case 'bump': return <><Code>{a.dep}</Code> <Code>{a.from}</Code> → <Code>{a.to}</Code>{a.breaking && <span className="ml-2 rounded border border-crimson-text/60 px-1.5 text-[11px] uppercase tracking-wider text-crimson-text">breaking</span>}</>;
    case 'breathe': return <>Run <Code>npm install && npm run build && npm test</Code></>;
  }
}

export function PlanView({ plan }: { plan: Plan }) {
  const phases = [0, 1, 2, 3, 4].map((p) => ({ p, steps: plan.steps.filter((s) => s.phase === p) })).filter((x) => x.steps.length > 0);
  return (
    <section aria-labelledby="plan-h" className="mt-12">
      <h2 id="plan-h" className="font-display text-3xl font-semibold">Resurrection plan</h2>
      <p className="mt-2 text-sm text-ash">{plan.steps.length} steps, Node {plan.runtime} LTS. Each step is small enough to verify on its own.</p>
      {plan.steps.length === 0 && <p className="mt-4 text-ash">No steps needed.</p>}
      <ol className="relative mt-6 space-y-8 border-l border-amber/25 pl-6">
        {phases.map(({ p, steps }) => (
          <li key={p}>
            <span className="absolute -left-[7px] mt-2 h-3 w-3 rounded-full border border-amber bg-obsidian" aria-hidden="true" />
            <h3 className="font-display text-2xl text-amber">Phase {p}: {PHASES[p]}</h3>
            <p className="text-sm text-ash">{PHASE_SUB[p]}</p>
            <ul className="mt-3 space-y-2">
              {steps.map((s) => (
                <li key={s.id} className="rounded-lg border border-bone/10 bg-charcoal/60 p-3">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-mono text-xs text-ash">{s.id}</span>
                    <span className="text-bone"><ActionText s={s} /></span>
                  </div>
                  <p className="mt-1 text-sm text-ash">{s.reason}</p>
                  {s.fixes.length > 0 && <p className="mt-1 text-xs text-ash/80">Fixes {s.fixes.length} finding{s.fixes.length > 1 ? 's' : ''}</p>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {plan.quarantine.length > 0 && (
        <div className="mt-10">
          <h3 className="font-display text-2xl text-crimson-text">Quarantine</h3>
          <p className="text-sm text-ash">Necromancer will not touch these on its own. A human decides.</p>
          <div className="mt-3 overflow-x-auto rounded-xl border border-crimson/40">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Quarantined dependencies</caption>
              <thead className="bg-crimson/15 text-xs uppercase tracking-wider text-ash">
                <tr><th scope="col" className="px-3 py-2">Package</th><th scope="col" className="px-3 py-2">Reason</th><th scope="col" className="px-3 py-2">Why</th></tr>
              </thead>
              <tbody className="divide-y divide-bone/10">
                {plan.quarantine.map((q) => (
                  <tr key={q.dep}><td className="px-3 py-2 font-mono text-bone">{q.dep}</td><td className="px-3 py-2 text-crimson-text">{q.reason}</td><td className="px-3 py-2 text-ash">{q.detail}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
