import { describe, expect, it } from 'vitest';
import { autopsy, majorsBehind, isAffected, parseManifest, serializeManifest, resolve, labelFor, deathScore, fnv1a32 } from '../index.js';
import { applyPlan } from '../planner/index.js';
import { buildKit } from '../kit/index.js';
import { renderSpec, checkTraceability } from '../specgen/index.js';
import { NOW, doc, oldWorld } from '../testing/fixtures.js';

describe('manifest', () => {
  it('keeps integer-like key order and formatting', () => {
    const s = '{\n    "b": 1,\n    "123": {\n        "x": 1.0\n    },\n    "a": []\n}';
    expect(serializeManifest(parseManifest(s))).toBe(s);
  });
  it('handles tabs and a trailing newline', () => {
    const s = '{\n\t"name": "x",\n\t"dependencies": {\n\t\t"a": "^1.0.0"\n\t}\n}\n';
    expect(serializeManifest(parseManifest(s))).toBe(s);
  });
});

describe('versions', () => {
  it('majorsBehind is 0 when latest is below resolved', () => {
    const d = doc('x', ['1.0.0', '2.0.0', '3.0.0'], '1.0.0');
    expect(majorsBehind(d, '3.0.0', '1.0.0')).toBe(0);
  });
  it('majorsBehind counts 0.x minors as breaking keys', () => {
    const d = doc('x', ['0.1.0', '0.2.0', '0.3.0', '1.0.0']);
    expect(majorsBehind(d, '0.1.0', '1.0.0')).toBe(3);
  });
  it('resolve prefers latest when it satisfies', () => {
    const d = doc('x', ['1.0.0', '1.5.0', '1.9.0'], '1.5.0');
    expect(resolve(d, '^1.0.0')).toBe('1.5.0');
    expect(resolve(d, 'github:a/b')).toBeNull();
  });
  it('isAffected handles introduced 0, fixed and last_affected', () => {
    const a = { package: 'x', ranges: [{ type: 'SEMVER' as const, events: [{ introduced: '0' }, { fixed: '1.2.0' }, { introduced: '2.0.0' }, { last_affected: '2.1.0' }] }] };
    expect(isAffected('1.1.9', a)).toBe(true);
    expect(isAffected('1.2.0', a)).toBe(false);
    expect(isAffected('2.1.0', a)).toBe(true);
    expect(isAffected('2.1.1', a)).toBe(false);
  });
});

describe('score', () => {
  it('labels', () => {
    expect(labelFor(0)).toBe('Alive');
    expect(labelFor(20)).toBe('Pale');
    expect(labelFor(80)).toBe('Dead as a doornail');
    expect(deathScore({ stale: 1, archived: 1, deprecated: 1, vulns: 1, majors: 1, runtime: 1, tooling: 1 })).toBe(100);
  });
  it('fnv1a32 is stable', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
  });
});

describe('autopsy on an old repo', () => {
  const r = autopsy(oldWorld(), NOW);
  it('finds the dead', () => {
    const ids = r.findings.map((f) => f.id);
    expect(ids).toContain('vulnerable:lodash:GHSA-p6mc-m468-83gw');
    expect(ids).toContain('deprecated:request');
    expect(ids).toContain('deprecated:node-sass');
    expect(ids).toContain('runtime-eol:_repo');
    expect(ids).toContain('ci-dead:_repo');
    expect(r.certificate.score).toBeGreaterThanOrEqual(40);
    expect(r.certificate.projectedScore).toBeLessThan(r.certificate.score);
  });
  it('plans the ritual', () => {
    const types = r.plan.steps.map((s) => `${s.id}:${s.action.type}:${'dep' in s.action ? s.action.dep : ''}`);
    expect(types[0]).toBe('S0.1:set-runtime:');
    expect(types).toContain('S1.2:replace:node-sass');
    expect(types).toContain('S1.3:remove:request');
    expect(r.plan.goal.lodash).toBe('4.17.21');
    expect(r.plan.steps.at(-1)!.action.type).toBe('breathe');
    const covered = new Set(r.plan.steps.flatMap((s) => s.fixes).concat(r.plan.quarantine.flatMap((q) => q.findings)));
    for (const f of r.findings) if (f.severity !== 'info') expect(covered.has(f.id)).toBe(true);
  });
  it('applyPlan rewrites the manifest in place', () => {
    const m = applyPlan(parseManifest(oldWorld().files.packageJson!), r.plan);
    const out = serializeManifest(m);
    expect(out).not.toContain('"request"');
    expect(out).toContain('"sass": "^1.80.0"');
    expect(out).toContain('"lodash": "^4.17.21"');
    expect(out).toContain('"node": ">=26"');
    expect(serializeManifest(applyPlan(m, r.plan))).toBe(out);
  });
  it('never prints undefined or null', () => {
    const text = JSON.stringify(r.certificate);
    expect(text).not.toMatch(/undefined|null(?!")/);
    expect(r.certificate.obituary).not.toMatch(/undefined|null/);
  });
  it('specs are traceable and the kit is deterministic', () => {
    const s = renderSpec(r, 'https://example.test');
    expect(checkTraceability(s.requirements, s.tasks, { strict: true }).errors).toEqual([]);
    const kit = buildKit(r, 'https://example.test');
    expect(Object.keys(kit)).toContain('.kiro/specs/resurrect-acme-old-app/tasks.md');
    expect(Object.keys(kit)).toContain('.github/workflows/necromancer-ci.yml');
    expect(JSON.stringify(buildKit(r, 'https://example.test'))).toBe(JSON.stringify(kit));
  });
  it('sandbox works without a repo', () => {
    const w = { ...oldWorld(), repo: null };
    const s = autopsy(w, NOW);
    expect(s.repo).toBe('sandbox');
    expect(s.certificate.obituary.startsWith('A nameless manifest')).toBe(true);
  });
});
