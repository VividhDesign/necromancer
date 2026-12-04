import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { AutopsyResult } from '@necro/core';
import { ApiError, ERROR_COPY, postManifest } from '../api';
import { Loader } from '../components/Loader';
import { ResultView } from '../components/ResultView';

const SAMPLE = `{
  "name": "haunted-shop",
  "version": "0.4.2",
  "scripts": { "build": "gulp build", "test": "mocha" },
  "dependencies": {
    "express": "^3.21.2",
    "request": "^2.88.0",
    "lodash": "^4.17.4",
    "moment": "^2.18.1"
  },
  "devDependencies": {
    "node-sass": "^4.12.0",
    "mocha": "^3.5.0",
    "tslint": "^5.8.0"
  },
  "engines": { "node": ">=6" }
}
`;
const MAX = 100 * 1024;

export function Sandbox() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<AutopsyResult | null>(null);
  const errId = useId();
  useEffect(() => { document.title = 'Sandbox — Necromancer'; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (new TextEncoder().encode(text).length > MAX) { setErr(ERROR_COPY.TOO_LARGE!); return; }
    try { JSON.parse(text); } catch { setErr('That is not valid JSON. Paste the whole package.json.'); return; }
    setBusy(true);
    try { setResult(await postManifest(text)); }
    catch (e2) { setErr(e2 instanceof ApiError ? e2.message : ERROR_COPY.INTERNAL!); }
    finally { setBusy(false); }
  };

  if (busy) return <Loader target="your package.json" lines={['Reading your package.json…', 'Asking npm what became of each dependency…', 'Consulting OSV.dev about old wounds…', 'Checking the Node.js release calendar…', 'Writing the death certificate…']} />;
  if (result) {
    return (
      <>
        <button type="button" onClick={() => setResult(null)} className="mb-6 text-sm text-amber hover:underline">← Examine another package.json</button>
        <ResultView r={result} source="sandbox" />
      </>
    );
  }
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-5xl font-semibold">Sandbox</h1>
      <p className="mt-3 text-ash">Paste a package.json. No GitHub needed, and nothing is stored. Necromancer reads it, checks npm and OSV.dev, and writes the plan.</p>
      <form onSubmit={submit} className="mt-8" noValidate>
        <div className="flex items-end justify-between">
          <label htmlFor="pj" className="text-sm text-bone">package.json</label>
          <button type="button" onClick={() => { setText(SAMPLE); setErr(null); }} className="text-sm text-amber hover:underline">Load a haunted sample</button>
        </div>
        <textarea id="pj" value={text} onChange={(e) => { setText(e.target.value); setErr(null); }} rows={18} spellCheck={false}
          aria-invalid={err ? true : undefined} aria-describedby={err ? errId : undefined}
          className="mt-2 w-full rounded-md border border-bone/20 bg-charcoal p-4 font-mono text-sm text-bone placeholder:text-ash/50 focus:border-amber"
          placeholder={'{\n  "name": "my-old-app",\n  "dependencies": { ... }\n}'} />
        <p id={errId} role="alert" className="mt-2 min-h-6 text-sm text-crimson-text">{err}</p>
        <button type="submit" disabled={!text.trim()} className="mt-2 rounded-md bg-amber px-6 py-3 font-semibold text-obsidian hover:brightness-110 disabled:opacity-40">Perform autopsy</button>
      </form>
    </div>
  );
}
