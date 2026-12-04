import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { AutopsyResult } from '@necro/core';
import { ApiError, ERROR_COPY, getAutopsy, getFeaturedResult } from '../api';
import { normalizeRepo } from '../lib';
import { Loader } from '../components/Loader';
import { ResultView } from '../components/ResultView';
import type { ResultSource } from '../components/ResultView';

type State =
  | { kind: 'loading' }
  | { kind: 'ok'; r: AutopsyResult; source: ResultSource; rerunError?: string }
  | { kind: 'error'; code: string };

export function AutopsyPage() {
  const { owner = '', repo = '' } = useParams();
  const target = normalizeRepo(`${owner}/${repo}`);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [rerunning, setRerunning] = useState(false);

  useEffect(() => {
    document.title = `${target ?? 'Autopsy'} — Necromancer`;
    if (!target) { setState({ kind: 'error', code: 'INVALID_INPUT' }); return; }
    let live = true;
    setState({ kind: 'loading' });
    (async () => {
      const snap = await getFeaturedResult(target);
      if (!live) return;
      if (snap) { setState({ kind: 'ok', r: snap, source: 'snapshot' }); return; }
      try {
        const r = await getAutopsy(target);
        if (live) setState({ kind: 'ok', r, source: 'live' });
      } catch (e) {
        if (live) setState({ kind: 'error', code: e instanceof ApiError ? e.code : 'INTERNAL' });
      }
    })();
    return () => { live = false; };
  }, [target]);

  const rerun = useCallback(async () => {
    if (!target) return;
    setRerunning(true);
    try {
      const r = await getAutopsy(target);
      setState({ kind: 'ok', r, source: 'live' });
    } catch (e) {
      setState((s) => (s.kind === 'ok' ? { ...s, rerunError: e instanceof ApiError ? e.message : ERROR_COPY.INTERNAL } : s));
    } finally {
      setRerunning(false);
    }
  }, [target]);

  if (state.kind === 'loading') return <Loader target={target ?? `${owner}/${repo}`} />;
  if (state.kind === 'error') {
    return (
      <div className="mx-auto max-w-xl py-16 text-center" role="alert">
        <p className="font-display text-5xl text-bone">No autopsy today</p>
        <p className="mt-4 text-lg text-ash">{ERROR_COPY[state.code] ?? ERROR_COPY.INTERNAL}</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/" className="rounded-md border border-amber/60 px-5 py-2 text-amber hover:bg-amber/10">Try another repo</Link>
          <Link to="/sandbox" className="rounded-md border border-bone/20 px-5 py-2 text-bone hover:border-amber">Use the sandbox</Link>
        </div>
      </div>
    );
  }
  return (
    <>
      {state.rerunError && <p role="alert" className="mb-4 rounded-md border border-crimson/50 bg-crimson/10 p-3 text-sm text-bone">{state.rerunError} Showing the featured snapshot.</p>}
      <ResultView r={state.r} source={state.source} onRerun={state.source === 'snapshot' ? rerun : undefined} rerunning={rerunning} />
    </>
  );
}
