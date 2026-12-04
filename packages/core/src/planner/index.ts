// Planner-lite (night scope): phases 0-4, minimal safe version, quarantine. No peer SCC grouping:
// each phase-3 dep is its own group, and a peer conflict goes to quarantine with reason `peer-conflict`.
import semver from 'semver';
import type { Plan, Quarantine, QuarantineReason, Step, StepAction, World, PhaseId } from '../model/index.js';
import { VERIFY } from '../model/index.js';
import type { Analysis } from '../autopsy/analyze.js';
import { breakingKey, healthy, minimalSafeVersion, rangeFor, stableVersions } from '../autopsy/versions.js';
import { targetRuntime } from '../autopsy/runtime.js';
import { bookEntry } from '../autopsy/book.js';
import { cloneManifest, sectionObj, setNodeEngine, DEP_SECTIONS, type Manifest } from '../autopsy/manifest.js';

const PRECEDENCE: QuarantineReason[] = ['unresolvable', 'no-safe-version', 'deprecated-no-replacement', 'peer-conflict'];
const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface Draft { phase: PhaseId; action: StepAction; group: string; reason: string; fixes: string[] }

export function buildPlan(world: World, a: Analysis, now: Date): Plan {
  const drafts: Draft[] = [];
  const quarantine = new Map<string, Quarantine>();
  const quarantineReasons = new Map<string, Set<QuarantineReason>>();
  const noteReason = (dep: string, r: QuarantineReason) => {
    if (!quarantineReasons.has(dep)) quarantineReasons.set(dep, new Set());
    quarantineReasons.get(dep)!.add(r);
  };
  const findingIds = (dep: string) => a.findings.filter((f) => f.dep === dep).map((f) => f.id);
  const has = (id: string) => a.findings.some((f) => f.id === id);
  const directNames = new Set(a.deps.map((d) => d.name));

  // ---- Phase 0 ----
  const runtime = a.runtime.major !== null && !a.runtimeEol ? a.runtime.major : targetRuntime(world.nodeCycles, now);
  if (a.runtime.major === null || a.runtimeEol) {
    drafts.push({ phase: 0, group: 'P0', action: { type: 'set-runtime', from: a.runtime.major, to: runtime },
      reason: a.runtime.major === null ? `No Node version is declared; pin Node ${runtime} LTS.` : `Node ${a.runtime.major} is end-of-life; move to Node ${runtime} LTS.`,
      fixes: [has('runtime-eol:_repo') ? 'runtime-eol:_repo' : 'runtime-unknown:_repo'].filter(has) });
  }
  if (a.ciDead > 0) {
    const from = world.files.travisYml !== null ? 'travis' : 'none';
    drafts.push({ phase: 0, group: 'P0', action: { type: 'replace-ci', from, to: 'github-actions' },
      reason: from === 'travis' ? 'travis-ci.org shut down in June 2021; add a GitHub Actions workflow.' : 'There is no CI; add a GitHub Actions workflow.',
      fixes: ['ci-dead:_repo'] });
  }
  if (a.noLockfile) drafts.push({ phase: 0, group: 'P0', action: { type: 'add-lockfile' }, reason: 'Commit a package-lock.json so installs are reproducible.', fixes: ['no-lockfile:_repo'] });

  // ---- Phase 1a: Book exorcisms ----
  const handled = new Set<string>();
  for (const d of a.deps) {
    const book = bookEntry(d.name);
    if (!book || book.kind !== 'deprecated') continue;
    handled.add(d.name);
    if (book.with === null || directNames.has(book.with)) {
      drafts.push({ phase: 1, group: `X:${d.name}`, action: { type: 'remove', dep: d.name, guide: book.guide },
        reason: book.with ? `${d.name} is dead and ${book.with} is already a dependency.` : `${d.name} is dead: ${book.guide}`, fixes: findingIds(d.name) });
      continue;
    }
    const rdoc = world.packages[book.with];
    const best = rdoc ? stableVersions(rdoc).filter((v) => healthy(rdoc, v, world.vulns[book.with!])).pop() : undefined;
    if (!rdoc || !best) {
      noteReason(d.name, 'unresolvable');
      continue;
    }
    drafts.push({ phase: 1, group: `X:${d.name}`, action: { type: 'replace', dep: d.name, with: book.with, withVersion: best, range: rangeFor(rdoc, best), guide: book.guide },
      reason: `${d.name} is dead; replace it with ${book.with}. ${book.guide}`, fixes: findingIds(d.name) });
  }

  // ---- goals (B6.2) ----
  const cur = new Map<string, string>();
  const goal = new Map<string, string>();
  const cand = new Map<string, string[]>();
  for (const d of a.deps) {
    if (handled.has(d.name) || !d.resolved) continue;
    const doc = world.packages[d.name];
    if (!doc) continue;
    cur.set(d.name, d.resolved);
    const c = stableVersions(doc).filter((v) => semver.gte(v, d.resolved!) && healthy(doc, v, world.vulns[d.name]));
    cand.set(d.name, c);
    goal.set(d.name, c.length ? c[c.length - 1]! : d.resolved);
  }
  const peerConflict = new Set<string>();
  const names = [...goal.keys()].sort(byName);
  const peersOk = (d: string, v: string) => {
    const peers = world.packages[d]?.versions[v]?.peerDependencies ?? {};
    return Object.entries(peers).every(([p, range]) => {
      const g = goal.get(p);
      if (g === undefined || p === d) return true;
      return semver.validRange(range) === null || semver.satisfies(g, range);
    });
  };
  for (let pass = 0, changed = true; changed; pass++) {
    if (pass >= 1000) throw new Error('goal fixpoint did not converge');
    changed = false;
    for (const d of names) {
      const g = goal.get(d)!;
      if (peersOk(d, g)) continue;
      const lower = (cand.get(d) ?? []).filter((c) => semver.lt(c, g) && peersOk(d, c)).pop();
      if (lower) { goal.set(d, lower); changed = true; }
      else peerConflict.add(d);
    }
  }

  // ---- Phase 1b: security ----
  for (const d of a.deps) {
    if (handled.has(d.name) || !d.resolved || !a.vulnsByDep[d.name]) continue;
    const doc = world.packages[d.name]!;
    const m = minimalSafeVersion(doc, world.vulns[d.name], d.resolved);
    if (!m) { noteReason(d.name, 'no-safe-version'); continue; }
    const ids = a.vulnsByDep[d.name]!.map((v) => v.id);
    drafts.push({ phase: 1, group: `X:${d.name}`, action: { type: 'bump', dep: d.name, from: d.resolved, to: m, range: rangeFor(doc, m), breaking: breakingKey(m) !== breakingKey(d.resolved) },
      reason: `${d.name}@${d.resolved} is affected by ${ids.join(', ')}; ${m} is the smallest safe version.`,
      fixes: ids.map((id) => `vulnerable:${d.name}:${id}`) });
    cur.set(d.name, m);
  }

  // ---- Phases 2 and 3 ----
  let gN = 0;
  for (const d of names) {
    if (peerConflict.has(d)) { noteReason(d, 'peer-conflict'); continue; }
    const c = cur.get(d)!, g = goal.get(d)!;
    if (!semver.gt(g, c)) continue;
    const doc = world.packages[d]!;
    const breaking = breakingKey(g) !== breakingKey(c);
    drafts.push({ phase: breaking ? 3 : 2, group: breaking ? `G${++gN}` : 'heal',
      action: { type: 'bump', dep: d, from: c, to: g, range: rangeFor(doc, g), breaking },
      reason: breaking ? `Raise ${d} across a breaking release: ${c} → ${g}.` : `Heal ${d} within its release line: ${c} → ${g}.`, fixes: [] });
    cur.set(d, g);
  }

  // order: phase, then (phase 1/2) dep name, phase 0 keeps its fixed order
  const depOf = (s: Draft) => ('dep' in s.action ? s.action.dep : '');
  const ordered = drafts.map((s, i) => ({ s, i })).sort((x, y) => x.s.phase - y.s.phase || (x.s.phase === 0 ? x.i - y.i : byName(depOf(x.s), depOf(y.s)) || x.i - y.i)).map((x) => x.s);

  // coverage rule: last bump/replace per dep also fixes deprecated:<dep> (goal not deprecated) and major-behind:<dep>
  const lastIdx = new Map<string, number>();
  ordered.forEach((s, i) => { if (s.action.type === 'bump' || s.action.type === 'replace') lastIdx.set(s.action.dep, i); });
  for (const [dep, i] of lastIdx) {
    const s = ordered[i]!;
    if (s.action.type !== 'bump') continue;
    const doc = world.packages[dep];
    if (has(`deprecated:${dep}`) && !doc?.versions[s.action.to]?.deprecated && !bookEntry(dep)) s.fixes.push(`deprecated:${dep}`);
    if (has(`major-behind:${dep}`)) s.fixes.push(`major-behind:${dep}`);
  }

  if (ordered.length) ordered.push({ phase: 4, group: 'breathe', action: { type: 'breathe' }, reason: `Run \`${VERIFY}\` and re-run the autopsy.`, fixes: [] });

  // ids
  const counters = [0, 0, 0, 0, 0];
  const steps: Step[] = ordered.map((s) => ({ id: `S${s.phase}.${++counters[s.phase]!}`, phase: s.phase, action: s.action, group: s.group, reason: s.reason, fixes: [...new Set(s.fixes)].sort(byName) }));

  // ---- coverage pass (B6.4) ----
  const covered = new Set(steps.flatMap((s) => s.fixes));
  for (const f of a.findings) {
    if (f.severity === 'info' || covered.has(f.id) || f.dep === null) continue;
    const reasons = quarantineReasons.get(f.dep) ?? new Set<QuarantineReason>();
    if (f.kind === 'deprecated') reasons.add('deprecated-no-replacement');
    if (f.kind === 'vulnerable') reasons.add('no-safe-version');
    const reason = PRECEDENCE.find((r) => reasons.has(r)) ?? 'no-safe-version';
    const q = quarantine.get(f.dep) ?? { dep: f.dep, reason, detail: '', findings: [] };
    if (PRECEDENCE.indexOf(reason) < PRECEDENCE.indexOf(q.reason)) q.reason = reason;
    q.findings.push(f.id);
    quarantine.set(f.dep, q);
  }
  const DETAIL: Record<QuarantineReason, string> = {
    'unresolvable': 'The package or its replacement could not be resolved on the registry.',
    'no-safe-version': 'No published version is free of the known vulnerabilities.',
    'deprecated-no-replacement': 'Deprecated with no known replacement; needs a human decision.',
    'peer-conflict': 'Peer dependency ranges hold it back; upgrade it together with its peers by hand.',
  };
  const qs = [...quarantine.values()].sort((x, y) => byName(x.dep, y.dep)).map((q) => ({ ...q, detail: DETAIL[q.reason], findings: q.findings.sort(byName) }));

  const goalOut: Record<string, string> = {};
  for (const s of steps) {
    if (s.action.type === 'bump') goalOut[s.action.dep] = s.action.to;
    if (s.action.type === 'replace') goalOut[s.action.dep] = s.action.withVersion;
  }
  const sortedGoal: Record<string, string> = {};
  for (const k of Object.keys(goalOut).sort(byName)) sortedGoal[k] = goalOut[k]!;
  return { runtime, steps, quarantine: qs, goal: sortedGoal, verify: VERIFY };
}

/** B6.5: pure, idempotent. */
export function applyPlan(manifest: Manifest, plan: Plan): Manifest {
  const m = cloneManifest(manifest);
  for (const s of plan.steps) {
    const act = s.action;
    for (const section of DEP_SECTIONS) {
      const obj = sectionObj(m, section);
      if (!obj) continue;
      if (act.type === 'bump') {
        for (const e of obj.entries) if (e[0] === act.dep) e[1] = act.range;
      } else if (act.type === 'replace') {
        for (const e of obj.entries) if (e[0] === act.dep) { e[0] = act.with; e[1] = act.range; }
      } else if (act.type === 'remove') {
        obj.entries = obj.entries.filter((e) => e[0] !== act.dep);
      }
    }
    if (act.type === 'set-runtime') setNodeEngine(m, '>=' + act.to);
  }
  return m;
}
