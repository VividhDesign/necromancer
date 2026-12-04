import fc from 'fast-check';
import semver from 'semver';
import type { NpmPackageDoc, NpmVersionInfo, OsvAffected, OsvEvent, OsvVuln, Severity, World } from '../model/index.js';
import { CYCLES, NOW } from './fixtures.js';

export const RUNS = Number(process.env.PBT_RUNS ?? 200);
export const params = { numRuns: RUNS, verbose: 1 as const };

export const arbVersion = fc
  .tuple(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 11 }))
  .map(([a, b, c, p]) => `${a}.${b}.${c}${p < 3 ? '-' + ['alpha.1', 'beta.2', 'rc.0'][p] : ''}`);

export const NAME_POOL = ['lodash', 'express', '123', '@a/b', 'request', 'node-sass', 'tslint', 'mocha', 'zeta', 'sass', 'eslint'];

export const arbPackageDoc = (name: string, peerNames: string[]): fc.Arbitrary<NpmPackageDoc> =>
  fc
    .uniqueArray(arbVersion, { minLength: 1, maxLength: 15 })
    .chain((vs) =>
      fc.tuple(
        fc.constant(vs),
        fc.array(fc.integer({ min: 0, max: 4 }).map((n) => n === 0), { minLength: vs.length, maxLength: vs.length }),
        fc.boolean(),
        fc.array(fc.option(fc.tuple(fc.constantFrom(...(peerNames.length ? peerNames : ['zeta'])), fc.constantFrom('^1.0.0', '>=2.0.0', '^0.3.0', '*')), { freq: 4 }), { minLength: vs.length, maxLength: vs.length }),
        fc.integer({ min: 0, max: 9 }),
      ),
    )
    .map(([vs, dep, _b, peers, lowLatest]) => {
      const versions: Record<string, NpmVersionInfo> = {};
      vs.forEach((v, i) => {
        const info: NpmVersionInfo = { version: v };
        if (dep[i]) info.deprecated = 'deprecated in test';
        const p = peers[i];
        if (p && p[0] !== name) info.peerDependencies = { [p[0]]: p[1] };
        versions[v] = info;
      });
      const stable = vs.filter((v) => semver.prerelease(v) === null).sort(semver.compare);
      const sorted = vs.slice().sort(semver.compare);
      const latest = stable.length ? (lowLatest === 0 && stable.length > 1 ? stable[0]! : stable[stable.length - 1]!) : sorted[sorted.length - 1]!;
      return { name, distTags: { latest }, versions };
    });

const arbSeverity = fc.constantFrom<Severity>('CRITICAL', 'HIGH', 'MODERATE', 'LOW', 'UNKNOWN');

export const arbRange = (versions: string[]): fc.Arbitrary<OsvEvent[]> => {
  const v = fc.constantFrom(...versions);
  return fc.array(
    fc.oneof(
      fc.oneof(fc.constant('0'), v).map((x): OsvEvent => ({ introduced: x })),
      v.map((x): OsvEvent => ({ fixed: x })),
      v.map((x): OsvEvent => ({ last_affected: x })),
      fc.integer({ min: 0, max: 20 }).chain((n): fc.Arbitrary<OsvEvent> => (n === 0 ? v.map((x) => ({ limit: x })) : v.map((x) => ({ fixed: x })))),
    ),
    { minLength: 1, maxLength: 5 },
  );
};

export const arbAffected = (pkg: string, versions: string[]): fc.Arbitrary<OsvAffected> =>
  fc.record({
    package: fc.constant(pkg),
    ranges: fc.array(fc.record({ type: fc.constantFrom<'SEMVER' | 'ECOSYSTEM'>('SEMVER', 'ECOSYSTEM'), events: arbRange(versions) }), { minLength: 1, maxLength: 2 }),
    versions: fc.option(fc.subarray(versions, { maxLength: Math.min(2, versions.length) }), { nil: undefined }),
  });

export const arbVulns = (pkg: string, versions: string[]): fc.Arbitrary<OsvVuln[]> =>
  fc.array(
    fc.record({ n: fc.integer({ min: 1, max: 9999 }), severity: arbSeverity, affected: arbAffected(pkg, versions) }).map((x) => ({
      id: `GHSA-${pkg.replace(/[^a-z0-9]/g, '')}-${x.n}`, aliases: [], summary: 'test vuln', severity: x.severity, affected: [x.affected],
    })),
    { maxLength: 3 },
  ).map((vs) => vs.filter((v, i) => vs.findIndex((w) => w.id === v.id) === i));

const indentArb = fc.constantFrom('  ', '    ', '\t');

export const arbWorld: fc.Arbitrary<World> = fc
  .uniqueArray(fc.constantFrom(...NAME_POOL), { minLength: 1, maxLength: 8 })
  .chain((names) =>
    fc.tuple(
      fc.constant(names),
      fc.tuple(...names.map((n) => arbPackageDoc(n, names))),
      fc.array(fc.constantFrom('dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'), { minLength: names.length, maxLength: names.length }),
      fc.array(fc.constantFrom('^', '~', '', 'latest', 'github:'), { minLength: names.length, maxLength: names.length }),
      indentArb,
      fc.boolean(),
      fc.record({
        created: fc.integer({ min: 2010, max: 2020 }),
        pushed: fc.integer({ min: 2015, max: 2026 }),
        archived: fc.boolean(),
        sandbox: fc.integer({ min: 0, max: 9 }),
        nvmrc: fc.option(fc.constantFrom('8', 'v10', 'lts/carbon', '22', 'lts/*', 'node', '0.12'), { nil: null }),
        travis: fc.boolean(),
        actions: fc.boolean(),
        lockfile: fc.constantFrom<'npm' | null>('npm', null),
        bookRepl: fc.integer({ min: 0, max: 9 }),
      }),
    ),
  )
  .chain(([names, docs, sections, prefixes, indent, nl, meta]) =>
    fc.tuple(...names.map((n, i) => arbVulns(n, Object.keys(docs[i]!.versions)))).map((vulnLists) => {
      const bySection: Record<string, [string, string][]> = {};
      names.forEach((n, i) => {
        const d = docs[i]!;
        const anyV = Object.keys(d.versions)[0]!;
        const p = prefixes[i]!;
        const spec = p === 'latest' ? 'latest' : p === 'github:' ? 'github:a/b' : p + anyV;
        (bySection[sections[i]!] ??= []).push([n, spec]);
      });
      const pkg: [string, unknown][] = [['name', 'gen'], ['version', '1.0.0']];
      for (const s of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) if (bySection[s]) pkg.push([s, bySection[s]]);
      const ser = (entries: [string, unknown][], depth: number): string =>
        '{\n' + entries.map(([k, v]) => indent.repeat(depth + 1) + JSON.stringify(k) + ': ' + (Array.isArray(v) ? ser(v as [string, unknown][], depth + 1) : JSON.stringify(v))).join(',\n') + '\n' + indent.repeat(depth) + '}';
      const packages: Record<string, NpmPackageDoc> = {};
      const vulns: Record<string, OsvVuln[]> = {};
      names.forEach((n, i) => { packages[n] = docs[i]!; if (vulnLists[i]!.length) vulns[n] = vulnLists[i]!; });
      if (meta.bookRepl < 8) {
        packages['sass'] ??= { name: 'sass', distTags: { latest: '1.80.0' }, versions: { '1.80.0': { version: '1.80.0' } } };
        packages['eslint'] ??= { name: 'eslint', distTags: { latest: '9.0.0' }, versions: { '8.0.0': { version: '8.0.0' }, '9.0.0': { version: '9.0.0' } } };
      }
      const created = `${meta.created}-02-03T00:00:00Z`;
      const pushed = `${Math.max(meta.created, meta.pushed)}-05-06T00:00:00Z`;
      return {
        schemaVersion: 1,
        fetchedAt: NOW.toISOString(),
        repo: meta.sandbox === 0 ? null : { owner: 'o', name: 'r', fullName: 'o/r', description: null, defaultBranch: 'main', createdAt: created, pushedAt: pushed, archived: meta.archived, stars: 7, license: null, htmlUrl: 'https://github.com/o/r' },
        files: { packageJson: ser(pkg, 0) + (nl ? '\n' : ''), nvmrc: meta.nvmrc, nodeVersion: null, travisYml: meta.travis ? 'node_js:\n  - "8"\n' : null, hasGithubActions: meta.actions, hasOtherCi: false, lockfile: meta.lockfile },
        packages, vulns, nodeCycles: CYCLES, warnings: [],
      } satisfies World;
    }),
  );

/** Literal OSV evaluation (B8 oracle). Deliberately a different algorithm from production isAffected. */
export function oracleAffected(v: string, a: OsvAffected): boolean {
  if (a.versions?.includes(v)) return true;
  for (const r of a.ranges) {
    if (r.type === 'GIT') continue;
    const key = (e: OsvEvent) => (e.introduced ?? e.fixed ?? e.last_affected ?? e.limit)!;
    const evs = r.events.map((e, i) => ({ e, i })).sort((x, y) => {
      const a1 = key(x.e), b1 = key(y.e);
      if (a1 === '0' || b1 === '0') return (a1 === '0' ? -1 : 0) - (b1 === '0' ? -1 : 0) || x.i - y.i;
      return semver.compare(a1, b1) || x.i - y.i;
    }).map((x) => x.e);
    if (evs.some((e) => e.limit !== undefined && e.limit !== '0' && semver.gte(v, e.limit))) continue;
    let affected = false;
    for (const e of evs) {
      if (e.introduced !== undefined && (e.introduced === '0' || semver.gte(v, e.introduced))) affected = true;
      else if (e.fixed !== undefined && semver.gte(v, e.fixed)) affected = false;
      else if (e.last_affected !== undefined && semver.gt(v, e.last_affected)) affected = false;
    }
    if (affected) return true;
  }
  return false;
}
