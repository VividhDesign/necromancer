import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import semver from 'semver';
import type { ScoreFactors, World } from '../model/index.js';
import { arbAffected, arbVersion, arbWorld, oracleAffected, params } from '../testing/arbitraries.js';
import { NOW } from '../testing/fixtures.js';
import { isAffected } from './osv.js';
import { deathScore, labelFor } from './score.js';
import { parseManifest, serializeManifest } from './manifest.js';
import { autopsy } from './index.js';

const KEYS: (keyof ScoreFactors)[] = ['stale', 'archived', 'deprecated', 'vulns', 'majors', 'runtime', 'tooling'];
const arbFactors = fc.record(Object.fromEntries(KEYS.map((k) => [k, fc.double({ min: 0, max: 1, noNaN: true })])) as Record<keyof ScoreFactors, fc.Arbitrary<number>>);
const LABEL_RANK = { Alive: 0, Pale: 1, Undead: 2, Zombie: 3, 'Dead as a doornail': 4 } as const;

describe('PBT (B8)', () => {
  it('P4a isAffected agrees with the literal OSV oracle', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(arbVersion, { minLength: 1, maxLength: 8 }).chain((vs) => fc.tuple(arbAffected('pkg', vs), fc.oneof(fc.constantFrom(...vs), arbVersion))),
        ([affected, v]) => isAffected(v, affected) === oracleAffected(v, affected),
      ),
      params,
    );
  });

  it('P8 score is an integer in [0,100], monotone in every factor; labels are monotone', () => {
    fc.assert(
      fc.property(arbFactors, fc.constantFrom(...KEYS), fc.double({ min: 0, max: 1, noNaN: true }), (f, k, bump) => {
        const s = deathScore(f);
        expect(Number.isInteger(s)).toBe(true);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(100);
        const raised = { ...f, [k]: Math.max(f[k], bump) };
        expect(deathScore(raised)).toBeGreaterThanOrEqual(s);
      }),
      params,
    );
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (a, b) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      return LABEL_RANK[labelFor(lo)] <= LABEL_RANK[labelFor(hi)];
    }), params);
  });

  it('P8 projectedScore <= score and majorsBehind >= 0 for any world', () => {
    fc.assert(fc.property(arbWorld, (w) => {
      const r = autopsy(w, NOW);
      expect(r.certificate.projectedScore).toBeLessThanOrEqual(r.certificate.score);
      for (const d of r.deps) expect(d.majorsBehind).toBeGreaterThanOrEqual(0);
    }), params);
  });

  it('P10a manifest round-trips byte for byte', () => {
    const arbText = fc.tuple(fc.dictionary(fc.string(), fc.jsonValue({ maxDepth: 3 })), fc.constantFrom('  ', '    ', '\t'), fc.boolean())
      .map(([o, ind, nl]) => JSON.stringify(o, null, ind) + (nl ? '\n' : ''));
    fc.assert(fc.property(arbText, (s) => serializeManifest(parseManifest(s)) === s), params);
    fc.assert(fc.property(arbWorld, (w) => serializeManifest(parseManifest(w.files.packageJson!)) === w.files.packageJson), params);
  });

  it('P6 autopsy is deterministic, also after shuffling World key and array order', () => {
    const shuffleKeys = <T>(o: Record<string, T>, order: number[]): Record<string, T> => {
      const ks = Object.keys(o);
      const out: Record<string, T> = {};
      ks.map((k, i) => ({ k, r: order[i % order.length]! })).sort((a, b) => a.r - b.r).forEach(({ k }) => { out[k] = o[k]!; });
      return out;
    };
    const rev = <T>(xs: T[], on: boolean) => (on ? xs.slice().reverse() : xs.slice());
    fc.assert(fc.property(arbWorld, fc.array(fc.integer(), { minLength: 1, maxLength: 20 }), fc.boolean(), (w, order, flip) => {
      const a = JSON.stringify(autopsy(w, NOW));
      expect(JSON.stringify(autopsy(w, NOW))).toBe(a);
      const shuffled: World = {
        ...w,
        packages: shuffleKeys(Object.fromEntries(Object.entries(w.packages).map(([k, d]) => [k, { ...d, versions: shuffleKeys(d.versions, order) }])), order),
        vulns: shuffleKeys(Object.fromEntries(Object.entries(w.vulns).map(([k, vs]) => [k, rev(vs, flip)])), order),
        nodeCycles: rev(w.nodeCycles, flip),
        warnings: rev(w.warnings, flip),
      };
      expect(JSON.stringify(autopsy(shuffled, NOW))).toBe(a);
    }), params);
  });

  it('P2/P7 no downgrades, full coverage, chained steps', () => {
    fc.assert(fc.property(arbWorld, (w) => {
      const r = autopsy(w, NOW);
      const { plan, deps, findings } = r;
      const names = new Set(deps.map((d) => d.name));
      const ids = plan.steps.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      const covered = new Set([...plan.steps.flatMap((s) => s.fixes), ...plan.quarantine.flatMap((q) => q.findings)]);
      for (const f of findings) if (f.severity !== 'info') expect(covered, f.id).toContain(f.id);
      const byDep = new Map<string, string[]>();
      for (const s of plan.steps) {
        if (s.action.type !== 'breathe') expect(s.reason.length).toBeGreaterThan(0);
        if ('dep' in s.action) expect(names.has(s.action.dep), s.action.dep).toBe(true);
        if (s.action.type === 'bump') {
          expect(semver.gt(s.action.to, s.action.from), `${s.action.dep} ${s.action.from}->${s.action.to}`).toBe(true);
          const chain = byDep.get(s.action.dep) ?? [];
          if (chain.length) expect(s.action.from).toBe(chain[chain.length - 1]);
          byDep.set(s.action.dep, [...chain, s.action.from, s.action.to]);
        }
      }
      for (const [dep, chain] of byDep) {
        const d = deps.find((x) => x.name === dep)!;
        expect(chain[0]).toBe(d.resolved);
        expect(plan.goal[dep]).toBe(chain[chain.length - 1]);
        expect(semver.gte(plan.goal[dep]!, d.resolved!)).toBe(true);
      }
    }), params);
  });
});
