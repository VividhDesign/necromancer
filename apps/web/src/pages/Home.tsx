import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ERROR_COPY, getFeatured } from '../api';
import type { FeaturedEntry } from '../api';
import { LABEL_STROKE, normalizeRepo } from '../lib';
import type { DeathLabel } from '@necro/core';

const STEPS = [
  { t: 'Autopsy', d: 'Reads package.json, the npm registry, OSV.dev and the Node release calendar. Scores how dead the repo is, with evidence for every finding.' },
  { t: 'Plan', d: 'Orders the fixes into five phases: prepare, exorcise, heal, raise, breathe. Smallest safe versions first. Anything risky goes to quarantine.' },
  { t: 'Kiro spec', d: 'Writes requirements, design and tasks that trace back to each finding, plus steering and a verify hook. Download the kit and run it in Kiro.' },
];

export function Home() {
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [featured, setFeatured] = useState<FeaturedEntry[]>([]);
  const nav = useNavigate();
  const errId = useId();
  useEffect(() => { document.title = 'Necromancer — raise dead JavaScript repos'; getFeatured().then(setFeatured); }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const repo = normalizeRepo(value);
    if (!repo) { setErr(ERROR_COPY.INVALID_INPUT!); return; }
    nav(`/autopsy/${repo}`);
  };
  return (
    <div>
      <section className="mx-auto max-w-3xl py-10 text-center sm:py-16">
        <p className="text-xs uppercase tracking-[0.4em] text-amber/80">Coroner for JavaScript repos</p>
        <h1 className="mt-4 font-display text-5xl font-semibold leading-tight text-bone sm:text-7xl">Every repo dies.<br /><span className="flicker text-amber">Some come back.</span></h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-ash">
          Give Necromancer a GitHub repo. It writes the death certificate, then a Kiro spec that brings the repo back, one verified step at a time.
        </p>
        <form onSubmit={submit} className="mx-auto mt-10 flex max-w-xl flex-col gap-3 sm:flex-row" noValidate>
          <label htmlFor="repo" className="sr-only">GitHub repo (owner/repo or URL)</label>
          <input id="repo" name="repo" value={value} onChange={(e) => { setValue(e.target.value); setErr(null); }}
            placeholder="request/request" autoComplete="off" spellCheck={false} aria-invalid={err ? true : undefined} aria-describedby={err ? errId : undefined}
            className="flex-1 rounded-md border border-bone/20 bg-charcoal px-4 py-3 font-mono text-bone placeholder:text-ash/60 focus:border-amber" />
          <button type="submit" className="rounded-md bg-amber px-6 py-3 font-semibold text-obsidian shadow-[0_0_24px_rgba(224,163,58,0.3)] hover:brightness-110">Perform autopsy</button>
        </form>
        <p id={errId} role="alert" className="mt-3 min-h-6 text-sm text-crimson-text">{err}</p>
        <p className="text-sm text-ash">No repo? <Link to="/sandbox" className="text-amber underline decoration-amber/40 hover:decoration-amber">Paste a package.json in the sandbox</Link>.</p>
      </section>

      {featured.length > 0 && (
        <section aria-labelledby="graves-h" className="mt-6">
          <h2 id="graves-h" className="text-center font-display text-3xl font-semibold">Featured graves</h2>
          <p className="mt-1 text-center text-sm text-ash">Famous JavaScript projects, examined. These load instantly.</p>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((f) => (
              <li key={f.repo}>
                <Link to={`/autopsy/${f.repo}`} className="tombstone group block h-full px-6 pb-6 pt-10 text-center transition-transform hover:-translate-y-1">
                  <span className="engraved block text-xs uppercase tracking-[0.3em] text-ash">Here lies</span>
                  <span className="engraved mt-2 block break-all font-display text-2xl font-semibold text-bone group-hover:text-amber">{f.repo}</span>
                  <span className="mt-3 block font-display text-xl" style={{ color: LABEL_STROKE[f.label as DeathLabel] ?? '#E8E2D0' }}>{f.label} · {f.score}</span>
                  <span className="mt-2 block text-sm text-ash">{f.causeOfDeath}</span>
                  {f.note && <span className="mt-3 block text-xs italic text-ash/80">{f.note}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="how-h" className="mt-20">
        <h2 id="how-h" className="text-center font-display text-3xl font-semibold">How the ritual works</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.t} className="rounded-xl border border-bone/10 bg-charcoal/60 p-6">
              <span className="font-display text-4xl text-amber/70">{i + 1}</span>
              <h3 className="mt-1 font-display text-2xl text-bone">{s.t}</h3>
              <p className="mt-2 text-sm text-ash">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
