# Necromancer brief

This brief is the source of truth for the Kiro specs.

## B1. Product in one paragraph

A user pastes `github.com/owner/repo` (or a raw `package.json` in the sandbox). Necromancer builds a **World**: repo metadata, manifest files, npm registry docs for every direct dependency, all known OSV vulnerabilities for those packages, and the Node.js release calendar. On that World it runs a **pure, deterministic** core, which produces:

- findings for each dependency;
- the Death Certificate (Death Score 0–100, label, born and died dates, cause of death, obituary, projected score after resurrection);
- a phased Resurrection Plan;
- a Kiro spec kit: `.kiro/specs/resurrect-<repo>/{requirements,design,tasks}.md`, steering, a hook, `RESURRECTION.md`, `.nvmrc`, and GitHub Actions CI.

The kit downloads as a zip, built client-side. The same core is also exposed as an **MCP server** (remote over HTTP and local over stdio) and packaged as a **Kiro Power**. **There is no LLM at runtime**: Bedrock is blocked on this account, and determinism makes property-based testing meaningful.

## B2. Architecture

```
Browser SPA (React) ──► CloudFront ──┬─ default ─► S3 (private, OAC): SPA + /featured/*.json
                                      ├─ /api/*  ─► Lambda Function URL (apps/api, Node 26 arm64)
                                      └─ /mcp    ─► same Lambda (packages/mcp JSON-RPC)
Lambda ─► api.github.com, raw.githubusercontent.com, registry.npmjs.org, api.osv.dev, endoflife.date
Kiro (any user) ─► MCP: https://<SITE>/mcp (remote)  or  node packages/mcp/dist/stdio.js (local)

packages/sources (I/O)  : buildWorld(repo) / buildWorldFromManifest(pkgJson) → World
packages/core   (pure)  : autopsy(world, now) → AutopsyResult {certificate, findings, plan}
                          renderSpec(result) → spec files;  buildKit(result) → KitFiles
apps/web                : calls /api/autopsy, renders, zips KitFiles with fflate
```

The core is isomorphic: the browser runs `buildKit` and the sandbox autopsy (the sandbox fetches through `/api/autopsy-manifest`; see B14).

## B4. Contracts (`packages/core/src/model`, TypeScript)

All types are plain data that can be serialised as JSON. Every collection in an output is sorted deterministically: by name first, then by semver.

```ts
// ---- World: everything the sources fetched (input to the pure core) ----
export interface RepoMeta { owner: string; name: string; fullName: string; description: string | null;
  defaultBranch: string; createdAt: string; pushedAt: string; archived: boolean; stars: number;
  license: string | null /* SPDX id */; htmlUrl: string; }
export interface RepoFiles { packageJson: string | null /* raw text */; nvmrc: string | null; nodeVersion: string | null;
  travisYml: string | null; hasGithubActions: boolean; hasOtherCi: boolean /* .circleci, appveyor */;
  lockfile: 'npm' | 'yarn' | 'pnpm' | null; }
export interface NpmVersionInfo { version: string; deprecated?: string; engines?: { node?: string };
  peerDependencies?: Record<string, string>; }
export interface NpmPackageDoc { name: string; distTags: Record<string, string> /* has 'latest' */;
  versions: Record<string, NpmVersionInfo>; }          // from the abbreviated registry doc
export type Severity = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW' | 'UNKNOWN';
export interface OsvEvent { introduced?: string; fixed?: string; last_affected?: string; limit?: string; }
export interface OsvAffected { package: string; ranges: { type: 'SEMVER' | 'ECOSYSTEM' | 'GIT'; events: OsvEvent[] }[];
  versions?: string[]; }
export interface OsvVuln { id: string; aliases: string[]; summary: string; severity: Severity;
  affected: OsvAffected[] /* npm entries for this package only */; published?: string; }
export interface NodeCycle { cycle: string /* "22", "0.12" */; codename: string | null; releaseDate: string;
  lts: string | false /* date LTS started */; eol: string | false; latest: string; }
export interface SourceWarning { source: 'github' | 'npm' | 'osv' | 'endoflife'; ref: string; message: string; }
export interface World { schemaVersion: 1; fetchedAt: string; repo: RepoMeta | null /* null = sandbox */;
  files: RepoFiles; packages: Record<string, NpmPackageDoc> /* direct deps + Book replacements */;
  vulns: Record<string, OsvVuln[]> /* by package name */; nodeCycles: NodeCycle[]; warnings: SourceWarning[]; }

// ---- Autopsy ----
export type DepKind = 'prod' | 'dev' | 'peer' | 'optional';
export interface Dep { name: string; kind: DepKind; spec: string /* range as written */;
  resolved: string | null /* B6.1 resolve(); null = not a semver range or unknown package */;
  latest: string | null; majorsBehind: number /* >= 0, B5 */; }
export type FindingKind = 'vulnerable' | 'deprecated' | 'legacy' | 'major-behind' | 'runtime-eol' | 'runtime-unknown' | 'ci-dead'
  | 'no-lockfile' | 'unresolvable' | 'archived' | 'stale';
export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export interface Evidence { source: 'github' | 'npm' | 'osv' | 'endoflife' | 'book'; ref: string /* URL or id */; }
export interface Finding { id: string /* `${kind}:${dep ?? '_repo'}` (+ `:${vulnId}` for vulnerable) */;
  kind: FindingKind; dep: string | null; severity: FindingSeverity; title: string; detail: string; evidence: Evidence[]; }
export interface ScoreFactors { stale: number; archived: number; deprecated: number; vulns: number;
  majors: number; runtime: number; tooling: number; }        // each in [0,1]
export type DeathLabel = 'Alive' | 'Pale' | 'Undead' | 'Zombie' | 'Dead as a doornail';
export interface Certificate { repo: string /* owner/name or "sandbox" */; score: number /* integer 0..100 */;
  label: DeathLabel; factors: ScoreFactors; born: string | null; lastBreath: string | null /* YYYY-MM-DD */;
  causeOfDeath: string; contributing: string[] /* max 3 */; obituary: string;
  projectedScore: number; projectedLabel: DeathLabel; }

// ---- Plan ----
export type PhaseId = 0 | 1 | 2 | 3 | 4;
export const PHASES = ['Prepare the body', 'Exorcise', 'Heal', 'Raise the bones', 'Breathe'] as const;
export const VERIFY = 'npm install && npm run build --if-present && npm test --if-present';
export type StepAction =
  | { type: 'set-runtime'; from: string | null; to: string /* LTS major, e.g. "24" */ }
  | { type: 'replace-ci'; from: 'travis' | 'none'; to: 'github-actions' }
  | { type: 'add-lockfile' }
  | { type: 'replace'; dep: string; with: string; withVersion: string; range: string; guide: string }
  | { type: 'remove'; dep: string; guide: string }
  | { type: 'bump'; dep: string; from: string; to: string; range: string /* text written to package.json */; breaking: boolean }
  | { type: 'breathe' };
export interface Step { id: string /* "S<phase>.<n>" */; phase: PhaseId; action: StepAction;
  group: string /* task grouping: "P0", "X:<dep>", "heal", "G1".., "breathe" */; reason: string;
  fixes: string[] /* finding ids */; }
export type QuarantineReason = 'no-safe-version' | 'deprecated-no-replacement' | 'peer-conflict' | 'unresolvable';
export interface Quarantine { dep: string; reason: QuarantineReason; detail: string; findings: string[]; }
export interface Plan { runtime: string; steps: Step[]; quarantine: Quarantine[];
  goal: Record<string, string> /* dep -> final version */; verify: string; }

// ---- Result, kit, specs ----
export interface AutopsyResult { schemaVersion: 1; repo: string; generatedAt: string /* now.toISOString() */;
  deps: Dep[]; findings: Finding[]; certificate: Certificate; plan: Plan; warnings: SourceWarning[]; }
export type KitFiles = Record<string, string>;          // repo-relative path -> content, keys sorted
export interface TaskItem { id: string; title: string; done: boolean; optional: boolean;
  requirements: string[]; children: TaskItem[]; }
export type SourceErrorCode = 'INVALID_INPUT' | 'NOT_FOUND' | 'NO_MANIFEST' | 'TOO_LARGE' | 'RATE_LIMITED' | 'UPSTREAM' | 'TIMEOUT';
// class SourceError extends Error { code: SourceErrorCode; source: string; status?: number; retryAfter?: number }
```

**Public API**: `packages/core/src/index.ts` re-exports each module's own `index.ts`.

| Function | Notes |
|---|---|
| `parseManifest(text)` | returns a `Manifest` |
| `serializeManifest(m)` | must round-trip byte for byte (B8 P10) |
| `autopsy(world, now: Date)` | returns an `AutopsyResult` |
| `computeFactors(world, deps, now)` | |
| `deathScore(f)` | |
| `labelFor(score)` | |
| `isAffected(version, affected)` | |
| `minimalSafeVersion(doc, vulns, from)` | |
| `buildPlan(world, deps, findings, now)` | |
| `applyPlan(manifest, plan)` | |
| `projectWorld(world, plan, now)` | |
| `renderSpec(result, { siteUrl })` | returns `{ 'requirements.md', 'design.md', 'tasks.md' }` |
| `parseTasks(md)` | returns `TaskItem[]` |
| `renderTasks(items)` | |
| `checkTraceability(spec, { strict })` | |
| `buildKit(result, { siteUrl })` | returns `KitFiles` |

**`Manifest` must preserve key order exactly, including integer-like keys such as `"123"`.** Plain `JSON.parse` moves integer-like keys to the front, so the parser keeps ordered entry lists for the top level and for each dependency map. It also records the indent (2 spaces, 4 spaces or a tab) and whether the file ends with a newline.

**`packages/sources`**:

- `buildWorld(repo: string, opts: { token?: string; fetch?: typeof fetch; now: Date })` returns `Promise<World>`.
- `buildWorldFromManifest(text, opts)` returns `Promise<World>`. It is the sandbox: `repo: null`, with no GitHub calls.

## B5. Death Score, label, certificate

**Factors.** Each factor is a number in [0, 1]. `now` is always injected.

| Factor | Weight | Formula |
|---|---|---|
| stale | 20 | `min(1, yearsSince(pushedAt)/5)`, where years = ms / (365.25·86 400 000). Sandbox: 0. |
| archived | 10 | `repo.archived ? 1 : 0` |
| deprecated | 20 | `1 − 0.7^n`, where n = direct deps whose resolved **or** latest version has a registry `deprecated` field, **or** whose Book entry kind is `deprecated`. Count each dep once. |
| vulns | 25 | `1 − Π(1 − w)` over distinct vuln ids affecting any resolved version. w: CRITICAL .5, HIGH .3, MODERATE .15, LOW .05, UNKNOWN .1 |
| majors | 10 | `1 − 0.85^Σ min(majorsBehind_d, 3)` |
| runtime | 10 | 0 if the declared Node major is supported on `now`; 1 if it is end-of-life; 0.3 if no runtime is declared or it can't be parsed |
| tooling | 5 | `min(1, 0.6·ciDead + 0.4·noLockfile)`. ciDead = 1 for Travis only; 0.5 for no CI; 0 if GitHub Actions or other CI exists. |

**Score and labels**

- `score = Math.round(Σ weight·factor)`. The weights sum to 100, so the score is an integer in 0..100.
- Labels:
  - below 20: **Alive**
  - 20–39: **Pale**
  - 40–59: **Undead**
  - 60–79: **Zombie**
  - 80 or above: **Dead as a doornail**

**majorsBehind** uses breaking keys, not raw majors. The breaking key of a version is:

- `[major]` when major > 0
- `[0, minor]` for 0.x
- `[0, 0, patch]` for 0.0.x

majorsBehind is the number of **distinct breaking keys** among published stable (non-prerelease) versions `v` with `resolved < v ≤ latest`, not counting resolved's own key. It is 0 when `latest ≤ resolved`, which can happen when a range resolves above the `latest` tag. **It is never negative.** A naive `major(latest) − major(resolved)` goes negative in that case, so P8-adjacent tests must cover it.

**Declared runtime.** Use the first match in this order:

1. `.nvmrc`
2. `.node-version`
3. `.travis.yml` `node_js` (the highest numeric entry; `node`, `stable` and `lts/*` count as no answer)
4. `engines.node` (`semver.minVersion(range)`)

Parsing rules:

- Strip a leading `v`.
- `lts/<codename>` maps to a cycle through `NodeCycle.codename`.
- Majors 0.x map to cycles `"0.10"` and `"0.12"`.

A declared major is end-of-life when `cycle.eol` is a date ≤ `now`. A major with no matching cycle is end-of-life if it is lower than the lowest supported major.

**Certificate**

- `born` = createdAt, `lastBreath` = pushedAt, both formatted `YYYY-MM-DD`.
- **Never use `toLocaleString` or `Intl` anywhere in core**: their output depends on the locale, which breaks P6. Format numbers with `toFixed`.
- `causeOfDeath` is the phrase for the factor with the largest `weight·factor`. Ties are broken by this fixed order: vulns, deprecated, stale, runtime, archived, majors, tooling.
- `contributing` is the next up to 3 factors whose `weight·factor ≥ 1`.

Cause phrases (fill the placeholders from the data):

| Factor | Phrase |
|---|---|
| vulns | "Acute poisoning: {n} known vulnerabilities ({c} critical, {h} high)" |
| deprecated | "Organ failure: {n} deprecated dependencies ({first two names})" |
| stale | "Neglect: no commit for {years.toFixed(1)} years" |
| runtime | "Old age: built for Node {major}, end-of-life since {eol}" |
| archived | "Buried by its owner: the repository is archived" |
| majors | "Atrophy: dependencies are {Σ} major versions behind" |
| tooling | "No heartbeat: CI on Travis (travis-ci.org shut down in June 2021)", or "No heartbeat: no CI and no lockfile" |

If score < 20, the cause is "Still breathing" and there are no contributing factors.

**Obituary.** Pick template `fnv1a32(repo) % 3`. Use template S for the sandbox.

- T0: "{name} was born on {born} and drew its last breath on {lastBreath}. It leaves behind {depCount} dependencies, {deadCount} of them already dead. Cause of death: {cause}. The ritual is prepared."
- T1: "Here lies {name}. It served {stars} stargazers faithfully until {cause_lower}. It has been silent for {years} years. With {stepCount} steps, it may walk again."
- T2: "{name} ({bornYear}–{diedYear}). Last seen running Node {runtime}. {vulnCount} curses linger in its bones. Necromancer believes it can rise again."
- S: "A nameless manifest, found in the sandbox. {depCount} dependencies, {deadCount} dead, {vulnCount} curses. Cause of death: {cause}."

When a value is missing, write "an unknown date" or "unknown" instead. The output must never contain "undefined" or "null"; add a unit test for this.

**Projected score**

1. Compute `projectWorld(world, plan, now)`:
   - the manifest after `applyPlan`, with Book replacements in place;
   - `pushedAt = now` and `archived = false` (resurrected in a fork or by the owner);
   - `.nvmrc = plan.runtime`, `travisYml = null`, `hasGithubActions = true`, `lockfile = 'npm'`.
2. Run the same factor code on it. `projectedScore = deathScore(projectedFactors)`.
3. Quarantined deps keep their findings, so the projection stays honest.
4. Property: `projectedScore ≤ score`.

### Findings table (normative)

| Kind | Id | Emitted when | Severity |
|---|---|---|---|
| vulnerable | `vulnerable:<dep>:<vulnId>` | the resolved version is affected | CRITICAL→critical, HIGH→high, MODERATE→medium, LOW→low, missing→medium |
| deprecated | `deprecated:<dep>` | the resolved or latest version is deprecated, or the Book kind is `deprecated` | high |
| legacy | `legacy:<dep>` | the Book kind is `legacy` | info |
| major-behind | `major-behind:<dep>` | majorsBehind ≥ 1 | medium if ≥ 3, else low |
| runtime-eol | `runtime-eol:_repo` | the declared Node runtime is EOL | high |
| runtime-unknown | `runtime-unknown:_repo` | no runtime declared, or it can't be parsed | low |
| ci-dead | `ci-dead:_repo` | Travis only, or no CI | medium |
| no-lockfile | `no-lockfile:_repo` | no lockfile | low |
| unresolvable | `unresolvable:<dep>` | the resolved version is null, or npm returns 404 | info |
| archived | `archived:_repo` | the repo is archived | info |
| stale | `stale:_repo` | ≥ 2 years since the last push | info |

- Evidence URLs: `https://osv.dev/vulnerability/<id>`, `https://www.npmjs.com/package/<dep>` and `https://endoflife.date/nodejs`.
- Sort findings by severity rank (critical first), then by id.
- **Coverage rule.** A dep's last bump or replace step also lists `deprecated:<dep>` (when the goal version is not deprecated) and `major-behind:<dep>` in its `fixes`. A `major-behind` finding left without a bump goes to quarantine with the existing reason, else `peer-conflict` if peers hold it back, else `no-safe-version`.

## B6. Planner (`packages/core/src/planner`)

**B6.1 Definitions** (use the `semver` package; never hand-roll comparisons)

- **stable(v)**: v has no prerelease tag.
- **resolve(doc, spec)**: mirrors a fresh `npm install` today.
  - If `spec` is a dist-tag (for example `"latest"`), return that tag's version.
  - Otherwise, if `semver.validRange(spec)`, return `latest` when it satisfies the spec, else `semver.maxSatisfying(stableVersions, spec)`.
  - Otherwise return null. This covers git, file, url, `npm:` aliases and `workspace:`.
- **healthy(d, v)**: `stable(v)`, and `!doc.versions[v].deprecated`, and `!isAffected(v, a)` for every `a` in `world.vulns[d]`.
- **m(d) = minimalSafeVersion(doc, vulns, from)**: the smallest stable `v ≥ from` that is affected by no vuln. Deprecation is ignored here, because security comes first. Returns null if there is none.
- **range rule** for writing target `t`:
  1. If `resolve(doc, '^'+t) === t`, write `^t`.
  2. Else if `resolve(doc, '~'+t) === t`, write `~t`.
  3. Else write exact `t`.

  Why: a caret range can re-resolve to a newer, *unhealthy* `latest`, which would undo the fix.

**B6.2 Goal fixpoint** (deps that are not replaced or removed by the Book and have a resolved version)

1. Let `cand(d)` be the healthy versions ≥ resolved(d), and set `goal(d) = max(cand(d))`.
   - If `cand(d)` is empty, set goal = resolved and leave quarantine to B6.4.
2. Repeat passes in dep-name order until nothing changes. Cap at 1000 passes, then throw.
   - For each `d`, check `doc[d].versions[goal(d)].peerDependencies` against the goals of peers that are also direct deps.
   - If a peer range is unsatisfied, lower `goal(d)` to the largest `c ∈ cand(d)` with `c < goal(d)` whose peer ranges are all satisfied.
   - If there is no such `c`, keep `goal(d)` and record `peer-conflict`.
3. Goals only ever go down, so the fixpoint terminates.

**B6.3 Steps by phase.** `cur(d)` starts at `resolved(d)` and advances with each emitted bump.

- **Phase 0, Prepare the body** (group `P0`), always in this order:
  1. `set-runtime`, if the declared runtime is null or end-of-life. Target = the highest cycle whose `lts` date ≤ now and that is not end-of-life on `now`. Fixes `runtime-eol:_repo` or `runtime-unknown:_repo`.
  2. `replace-ci`: from `travis` when there is `.travis.yml` but no Actions; from `none` when there is no CI at all. Fixes `ci-dead:_repo`.
  3. `add-lockfile`, if there is no lockfile. Fixes `no-lockfile:_repo`.
- **Phase 1, Exorcise**:
  1. **Book entries of kind `deprecated`**, in name order.
     - If the replacement is null, or the replacement is already a direct dep: emit `remove` with the Book guide.
     - Otherwise emit `replace` with `withVersion = max healthy version of the replacement`, plus the range rule.
     - If the replacement's doc is missing: quarantine `unresolvable`.
     - Group `X:<dep>`. Fixes every finding of that dep.
  2. **Security**, for each remaining dep whose resolved version is affected, in name order.
     - Emit `bump cur→m(d)` (group `X:<dep>`), fixing all `vulnerable:<dep>:*`.
     - If `m(d)` is null, quarantine `no-safe-version`.
- **Phase 2, Heal** (one group, `heal`): `bump cur→goal` when `goal > cur` and both have the same breaking key (B5).
- **Phase 3, Raise the bones**: `bump cur→goal` with `breaking: true` when the breaking keys differ and `goal > cur`.
  - Build a graph with an edge `p → d` when `d@goal` has a peer range on `p`.
  - Find SCCs (Tarjan). Order the condensation with Kahn's algorithm; break ties by the smallest dep name in each component.
  - Each component is one group `G1, G2, …` in that order. Within a group, order by name.
- **Phase 4, Breathe**: one `breathe` step (group `breathe`) if any other step exists.

**B6.4 Coverage pass**

- Every non-info finding must end up in some step's `fixes`.
- Any that doesn't goes into the quarantine entry for its dep. Create the entry if needed, using the reason with the highest precedence: `unresolvable` > `no-safe-version` > `deprecated-no-replacement` > `peer-conflict`.
- Example: a whole package deprecated with no Book entry becomes `deprecated-no-replacement`.
- Step ids are `S<phase>.<n>`, numbered in final order. `plan.goal` holds the last `to` (or `withVersion`) for every dep that has a step.

**B6.5 `applyPlan(manifest, plan)`** — pure and idempotent. Apply the steps in order:

- **`bump`**: set the spec to `range` in **every** section where the dep appears.
- **`replace`**: rename the key in place (same position) to `with`, with `range`. If the old key is gone, do nothing.
- **`remove`**: delete the key. If it is already gone, do nothing.
- **`set-runtime`**: set `engines.node = ">=" + to`, appending `engines` at the end if it is missing.
- Every other step type leaves the manifest unchanged.

## B7. Book of the Dead (`packages/core/src/data/book.json`)

`{ "version": 1, "entries": [{ "name", "kind": "deprecated" | "legacy", "with": string | null, "guide" }] }`

- The executor writes this file at G0 and runs `scripts/verify-book.mjs` at G2. Any entry the registry does not mark as deprecated is downgraded to `legacy`.
- `legacy` entries only produce `info` findings. They never count toward the Death Score and never create steps; they show up as advice in RESURRECTION.md.

| Dead package | Kind (pre-verify) | Replacement | Guide (short) |
|---|---|---|---|
| request, request-promise, request-promise-native | deprecated | — (remove) | Use built-in `fetch` (Node 18+); `res.json()` for JSON |
| node-sass | deprecated | sass | Dart Sass; `/` division → `math.div` |
| tslint | deprecated | eslint | Add typescript-eslint; port tslint.json rules; delete tslint.json |
| babel-eslint | deprecated | @babel/eslint-parser | Change `parser` in the ESLint config |
| node-uuid | deprecated | uuid | `import { v4 } from 'uuid'` |
| istanbul | deprecated | nyc | The registry notice points to nyc |
| coffee-script | deprecated | coffeescript | Renamed package |
| jade | deprecated | pug | Renamed; syntax mostly the same |
| gulp-util | deprecated | — (remove) | Use the standalone helpers named in its deprecation notice |
| phantomjs-prebuilt | deprecated | puppeteer | Headless Chrome instead of PhantomJS |
| uglify-es | deprecated | terser | Maintained fork, same API |
| popper.js | deprecated | @popperjs/core | v2 API: `createPopper` |
| @babel/polyfill | deprecated | core-js | Import `core-js/stable` |
| circular-json | deprecated | flatted | `stringify`/`parse` from flatted |
| node-pre-gyp | deprecated | @mapbox/node-pre-gyp | Scoped package is maintained |
| sourcemap-codec | deprecated | @jridgewell/sourcemap-codec | Same API |
| rollup-plugin-babel / -node-resolve / -commonjs | deprecated | @rollup/plugin-babel / -node-resolve / -commonjs | Scoped plugins |
| xmldom | deprecated | @xmldom/xmldom | Moved to a scope |
| left-pad | deprecated | — (remove) | `String.prototype.padStart` |
| querystring | deprecated | — (remove) | Built-in `node:querystring` or `URLSearchParams` |
| crypto | deprecated | — (remove) | Built-in `node:crypto` |
| babel-preset-es2015 | deprecated | @babel/preset-env | Part of the Babel 6 → 7 move |
| text-encoding | deprecated | — (remove) | Global `TextEncoder` / `TextDecoder` |
| moment, bower, enzyme, node-fetch, react-scripts | legacy | — | Advice only (dayjs/date-fns; npm; Testing Library; built-in fetch; Vite) |

**Never in the Book** (the registry alone decides for these): lodash, underscore, async, express, body-parser, jquery, chalk, debug, glob, mkdirp, rimraf, uuid, axios, commander, yargs, mocha, chai, webpack.

## B8. Correctness properties (fast-check)

**Setup**

- Arbitraries live in `packages/core/src/testing/arbitraries.ts`.
- `now` is fixed at `2026-12-04T00:00:00Z`. Node cycles come from a fixture copied from the real snapshot.
- Each test is named `"P<n> <title>"` and uses `numRuns = PBT_RUNS` (quick 50, default 200, CI 1000). Print the seed on failure.

**Generators**

| Arbitrary | What it generates |
|---|---|
| `arbVersion` | major, minor and patch each in 0–6; prerelease 10% of the time |
| `arbPackageDoc` | 1–15 unique versions; `latest` = max stable 90% of the time, a lower one 10%; 20% deprecated; peer ranges to other generated names |
| `arbVulns` | 0–3 per package, built from the doc's versions: `introduced` "0" or a version, `fixed` / `last_affected` / none, sometimes `versions[]`; random severity |
| `arbWorld` | 1–8 deps |
| `arbManifestText` | random key order, indent 2, 4 or tab; trailing newline yes or no |
| `arbTaskTree` | task trees for the tasks round-trip |

`arbWorld` builds:
- dep names from a pool that includes integer-like (`"123"`), scoped (`@a/b`) and Book names (`request`, `node-sass`, `tslint`);
- Book replacements present 80% of the time;
- random repo dates and file flags.

| # | Property | Spec |
|---|---|---|
| P1 | Topological order: for every phase-3 edge `p → d`, `index(p) < index(d)` or they share a group | S2 |
| P2 | No downgrades: every bump has `semver.gt(to, from)`; `goal ≥ resolved`; no step touches a dep that is not in the manifest | S2 |
| P3 | Safe targets: every bump `to` / replace `withVersion` is affected by no vuln; every vulnerable resolved dep has a safe step or a `no-safe-version` quarantine | S2 |
| P4a | `isAffected` agrees with a literal OSV oracle (below) for any version and range | S1 |
| P4b | `minimalSafeVersion` equals the brute force `sortedStable.find(v ≥ from && no oracle hit)` | S2 |
| P5 | Idempotence and fixpoint (below) | S2 |
| P6 | Determinism: `autopsy` output is JSON-identical across two calls, and after shuffling every record key order and array order in the World | S1 (S2 extends to plans) |
| P7 | Coverage and chains (below) | S2 |
| P8 | Score (below) | S1 |
| P9 | Spec traceability: for any generated result, `renderSpec` passes `checkTraceability(strict)` with zero errors; one task per plan group | S2 |
| P10a | `serializeManifest(parseManifest(s)) === s` | S1 |
| P10b | `parseTasks(renderTasks(t))` deep-equals `t` | S2 |

Property details:

- **P5**: `applyPlan(applyPlan(m,p),p)` deep-equals `applyPlan(m,p)`. Also, `buildPlan` on `projectWorld(w,p,now)` has no phase 0–3 steps and the same quarantined deps.
- **P7**: every non-info finding id is in some `step.fixes` or `quarantine.findings`. Each dep's steps chain: the first `from` is `resolved`, each later `from` is the previous `to`, and the last value is `plan.goal[d]`. Step ids are unique, and every non-breathe step has a reason.
- **P8**: `deathScore` is an integer in [0,100] for any factors in [0,1]⁷. Raising one factor never lowers the score. `labelFor` is monotone. `projectedScore ≤ score`. `majorsBehind ≥ 0`.

**OSV oracle** (from the OSV schema's evaluation pseudo-code). For each SEMVER or ECOSYSTEM range (ignore GIT):

1. Sort the events by version, treating `introduced: "0"` as the lowest.
2. Walk them in order:
   - `introduced` with v ≥ it sets affected = true;
   - `fixed` with v ≥ it sets affected = false;
   - `last_affected` with v > it sets affected = false;
   - `limit` with v ≥ it means not affected.
3. A version listed in `versions[]` is always affected.

The production `isAffected` must be implemented differently, for example by converting events to semver ranges. That way the two can disagree, and the property means something.

**Findings log.** Every real failure goes in `docs/pbt-findings.md` as:

```
## HH:MM IST — P<n> <title>
- Counterexample (shrunk) · seed
- Root cause
- Fix and commit
- Status: fixed / open / accepted (why)
```

Where bugs usually hide (a list of places to look, *not* findings to claim):
- integer-like key reordering (P10a)
- the `latest` tag sitting below the resolved version (majorsBehind)
- prereleases leaking into targets (P2, P3)
- `last_affected` vs `fixed` off-by-one, and `introduced: "0"` (P4a)
- peer cycles (P1)
- caret ranges re-resolving to an unhealthy `latest` (P5)
- locale formatting and unsorted keys (P6)

If a property catches a real bug, fix one of them through a Kiro **Bugfix spec**, if this Kiro version offers it. That makes great evidence for the write-up.

## B9. Data sources (`packages/sources`, Node 22 and browser-safe `fetch`)

**HTTP client**

- `getJson`/`getText` use `AbortSignal.timeout(8000)`.
- Retry once (after 300 ms) on network errors and 5xx. Never retry other 4xx.
- One limiter of concurrency 8 per `buildWorld`, and an overall 25 s deadline that ends in `TIMEOUT`.
- `User-Agent: necromancer/1.0 (+https://github.com/VividhDesign/necromancer)`.
- Send the token **only** to `api.github.com`.
- In-memory TTL cache (15 min, 500 entries) for npm docs and OSV records. It only helps warm Lambdas; core never sees it.

**Caps**

| Limit | Value | When exceeded |
|---|---|---|
| package.json size | 512 KB | `TOO_LARGE` |
| Other raw files | 64 KB each | |
| Direct deps | 150 | `TOO_LARGE` |
| OSV records | 400 | keep the first 400 by id and add a warning |

**GitHub** (with a token, about 3 API calls per autopsy)

1. `GET https://api.github.com/repos/{o}/{r}`, with headers `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`. Follow redirects for renamed repos.
   - 404 → `NOT_FOUND`; this also covers private repos.
   - 403 or 429 with `x-ratelimit-remaining: 0` → `RATE_LIMITED`, with `retryAfter` from `x-ratelimit-reset`.
2. `GET /repos/{o}/{r}/contents/?ref={branch}` returns the root listing. Read lockfiles, `.travis.yml`, `.nvmrc`, `.node-version` and other CI (`.circleci`, `appveyor.yml`, `.gitlab-ci.yml`, `azure-pipelines.yml`) from the names alone.
3. `GET /repos/{o}/{r}/contents/.github/workflows?ref={branch}`, only if `.github` exists. A non-empty listing means Actions is present.
4. Fetch only the small files that exist, from `https://raw.githubusercontent.com/{o}/{r}/{branch}/{path}`: package.json, .nvmrc, .node-version, .travis.yml. No root `package.json` → `NO_MANIFEST`. Monorepos: only the root manifest is read, and the UI says so.

**npm**

- Request: `GET https://registry.npmjs.org/{name}`, where scoped names are written `@scope%2Fname`. Send `Accept: application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8`.
- Keep only `dist-tags` and, per version, `deprecated`, `engines.node` and `peerDependencies`.
- Fetch: every direct dep whose spec is a range or a dist-tag, plus the replacements of Book entries that are present.
- A 404 adds a warning and an `unresolvable` (info) finding.

**OSV**

1. `POST https://api.osv.dev/v1/querybatch` with `{"queries":[{"package":{"ecosystem":"npm","name":…}}]}`, one package-only query for every fetched package. Package-only queries return all vulns, which the planner needs.
2. Follow each result's `next_page_token` by repeating that single query with `page_token`.
3. Fetch details with `GET https://api.osv.dev/v1/vulns/{id}` (concurrency 8).
4. Skip records that have `withdrawn`.
5. Severity = `database_specific.severity` when it is CRITICAL, HIGH, MODERATE or LOW; otherwise `UNKNOWN`.
6. Keep only `affected` entries with ecosystem `npm` and the same package name.

**endoflife.date**

- `GET https://endoflife.date/api/nodejs.json` (v0). If that path is gone, use `https://endoflife.date/api/v1/products/nodejs` and map its fields (B28).
- Codename fallback map: argon 4, boron 6, carbon 8, dubnium 10, erbium 12, fermium 14, gallium 16, hydrogen 18, iron 20, jod 22, krypton 24.
- If it is unreachable, use the bundled snapshot `packages/sources/src/data/nodejs-eol.json` (the executor writes it at G0) and add a warning.

## B10. Kit format (`packages/core/src/specgen` + `kit`)

`slug` = `owner-repo`, lowercased, with anything outside `[a-z0-9-]` turned into `-`. The sandbox slug is `sandbox`. Each kit file maps to its paths:

| Path | Content |
|---|---|
| `.kiro/specs/resurrect-<slug>/requirements.md` | Same Markdown shape as this repo's `.kiro/specs/autopsy-engine/requirements.md`, which Kiro generated: Introduction (certificate summary, data sources, date), then one `### Requirement N: <Phase name>` **only for phases that have steps**, numbered consecutively. Each has a User Story and EARS criteria: one per runtime/CI/lockfile item; one per Exorcise dep ("WHEN dependencies are installed THE SYSTEM SHALL NOT include {dep}@{resolved}, affected by {ids}" / "THE SYSTEM SHALL replace {dead} with {with}"); one per Heal dep; one per Raise group; Breathe = verify exits 0, no downgrades, quarantine documented. |
| `.../design.md` | Overview; a Mermaid flowchart of the phases; a dependency table (dep, from, to, phase, why); a quarantine table with reasons; per breaking bump, a risk note and the link `https://www.npmjs.com/package/<name>?activeTab=versions`; correctness properties for the resurrected repo (no downgrades, no known-vulnerable version outside quarantine, verify passes after every task); testing strategy (if the repo has no tests, task 1 adds a smoke test that loads the main entry). |
| `.../tasks.md` | One top-level task per phase present. Groups (`X:<dep>`, `heal`, `G<n>`) are subtasks. Each leaf task has bullet steps, the line "Run `{verify}`; fix only what this step broke", and `_Requirements: …_`. The last task re-runs the autopsy at `{siteUrl}/autopsy/{owner}/{repo}`. |
| `.kiro/steering/resurrection.md` | Front matter `inclusion: always`. Rules: one phase at a time; never downgrade; run verify after every task; fix code, never weaken tests; add no dependencies beyond the plan; list of quarantined deps. |
| `.kiro/hooks/resurrection-verify.*` | Same file format as this repo's IDE-generated `spec-sync-check` hook (read it). Trigger: post task execution. Command: verify. |
| `RESURRECTION.md` | The certificate, a plan table, quarantine, legacy advice, and "How to run in Kiro": 1) unzip into the repo root; 2) open in Kiro and Trust; 3) Specs → resurrect-<slug> → Run all tasks. Footer: "Generated by Necromancer (MIT) — {siteUrl}". |
| `.nvmrc` | `{runtime}\n` |
| `.github/workflows/necromancer-ci.yml` | Only if there is a `replace-ci` step. It uses a new file name, so it never clobbers an existing workflow: checkout and setup-node (current majors) with `node-version-file: .nvmrc`, then `npm install`, `npm run build --if-present`, `npm test --if-present`. |

**Traceability rules.** The core's `checkTraceability` and `scripts/check-traceability.mjs` implement the same rules (B3.3).

- Criterion ids are `N.k`.
- Every leaf task has `_Requirements:_`.
- Every referenced id exists.
- Task ids are unique and hierarchical.
- In strict mode, every criterion is covered by at least one task.

**Determinism.** The kit is a pure function of `(result, siteUrl)`, with keys sorted. The web app zips it with fflate `zipSync` using a fixed `mtime` of `2026-10-31T00:00:00Z`, so the same input gives a byte-identical zip.

`scripts/necropolis.mjs` is a local CLI for the demo:

- `node scripts/necropolis.mjs autopsy <owner/repo>` prints a summary.
- `node scripts/necropolis.mjs kit <owner/repo> --out <dir>` writes the kit files.
- The script runs `buildWorld`, `autopsy` and `buildKit` through a small esbuild bundle in `.cache/` (gitignored), because Node can't import the workspace TS sources directly. `precompute-featured.mjs` uses the same bundle.

## B13. Web app (`apps/web`: Vite, React, react-router, Tailwind v4)

**Routes**

| Route | Content |
|---|---|
| `/` | H1 "Raise dead JavaScript repos." Subtitle: "Necromancer examines a GitHub repo, explains why it stopped working, and writes a Kiro spec that brings it back, step by step, with tests." Exhume input (accepts `owner/repo` or a github.com URL and normalises it), button **Exhume** (subtitle "Analyse"). Featured tombstones grid. **Seed demo data** button. Link "Paste a package.json instead" to `/sandbox`. "How it works" in 3 steps. Footer with attribution. |
| `/autopsy/:owner/:repo` | If `/featured/{owner}__{repo}.json` exists, show it at once with "Snapshot from {date}" and a **Re-run autopsy** button (calls the API). Otherwise call `GET /api/autopsy?repo=`. Ritual loader (4 lines, the real sources): "Reading the grave (GitHub)…", "Consulting the registry (npm)…", "Reading the curses (OSV.dev)…", "Checking the calendar of the dead (endoflife.date)…". Then: Death Certificate, projected score, findings, plan timeline, spec preview, Download kit, Share. Each autopsy is added to the graveyard. |
| `/graveyard` | localStorage key `necro:graveyard`: at most 50 entries `{repo, score, label, at}`, newest first, merged with featured. "Clear graveyard" button. Empty state: "No graves yet. Exhume a repo or seed the demo data." |
| `/sandbox` | Textarea "Paste a package.json" (at most 100 KB, counter shown) → `POST /api/autopsy-manifest` → the same result view, repo "sandbox". The kit works (slug `sandbox`). |
| `/about` | How the score works (B5 factors and weights in a table), determinism, the PBT properties (list from B8), "Built with Kiro" (links to KIRO.md and `.kiro/` in the repo), data sources and attribution: "Vulnerability data: OSV.dev (includes the GitHub Advisory Database, CC-BY 4.0). Package data: npm registry. Runtime data: endoflife.date." |
| `*` | "This grave is empty." with a link home. |

**Result view parts**
- **Death Certificate** (the hero card):
  - score dial with a text equivalent;
  - label; born and last breath;
  - cause of death and contributing causes (max 3); obituary;
  - wax seal "Certified by Necromancer";
  - `generatedAt` and the data sources.
- **Projected score:** "After resurrection: {projectedScore}/100 ({projectedLabel})". When projectedLabel is Alive, play "IT'S ALIVE" once.
- **Findings:**
  - grouped by severity, with filter chips;
  - each finding has a text severity label (not colour alone), title, detail and evidence links (`target="_blank" rel="noopener noreferrer"`).
- **Plan timeline:**
  - five phases, each with a plain subtitle;
  - one row per step: action, from → to, reason, "fixes N";
  - a quarantine table with reasons.
- **Spec preview:** tabs for `requirements.md`, `design.md`, `tasks.md`, `RESURRECTION.md`, shown as wrapped monospace `<pre>`. No Markdown library.
- **Download kit:**
  - runs `buildKit(result, { siteUrl })` in the browser and zips it (fflate, B10) to `necromancer-kit-<slug>.zip`;
  - below the button: "Unzip into the repo root, open in Kiro, then Specs → Run all tasks."
- **Share:** copies the page URL (toast "Link copied").

**Seed demo data.**
- Fetch `/featured/index.json` and every featured result, then write graveyard entries.
- Toast "Seeded N graves".
- This is how judges see a full app even if GitHub rate-limits.
- `/featured/index.json` = `[{ repo, score, label, causeOfDeath, generatedAt }]`.

**Client rules**
- `apps/web/src/api.ts` has `getFeatured()`, `getFeaturedResult(repo)`, `getAutopsy(repo)` and `postManifest(text)`. It maps `{error:{code}}` (or the HTTP status) to the error copy below.
- `siteUrl = window.location.origin`.
- The browser only runs pure core code (`buildKit`, render helpers). It never runs `buildWorld`: the server builds the World.
- State is React state plus small localStorage helpers. No state library. Router: `createBrowserRouter`.
- No third-party logos anywhere (GitHub, npm, OSV, AWS, Kiro); use text links only.
- `index.html` has `<html lang="en">`, title, description and Open Graph tags. `og:image` points to `/og.png` (1200×630, made from a certificate screenshot). Its absolute URL is set after the first deploy.

### Design tokens (copy into ui-design.md)

```css
@import "tailwindcss";
@theme {
  --color-obsidian: #0B0B0D;     /* page background */
  --color-charcoal: #16161A;     /* cards */
  --color-charcoal-2: #1F1F24;   /* raised cards, inputs */
  --color-bone: #E8E2D0;         /* main text */
  --color-ash: #9C968A;          /* secondary text */
  --color-amber: #E0A33A;        /* candle light: primary actions, focus, "alive" */
  --color-crimson: #B3242E;      /* FILLS ONLY: seal, critical badge background */
  --color-crimson-text: #E5484D; /* red text, only on obsidian or charcoal */
  --font-display: "Cormorant Garamond", Georgia, serif;
  --font-sans: "Inter", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}
```

**Contrast** (WCAG ratio; AA text needs 4.5):

| Pair | Ratio | Verdict |
|---|---|---|
| bone on obsidian | 15.2 | OK |
| ash on obsidian | 6.7 | OK |
| amber on obsidian | 8.9 | OK |
| crimson-text on obsidian | 5.0 | OK |
| crimson-text on charcoal | 4.6 | OK |
| crimson-text on charcoal-2 | 4.2 | **never** |
| crimson on obsidian | 3.0 | fills/borders only, **never text** |
| bone on a crimson fill | 5.0 | OK (critical badge, seal text) |
| obsidian on an amber fill | 8.9 | OK (primary button) |

**Label colours:**
- Alive → amber;
- Pale → bone;
- Undead → ash;
- Zombie → crimson-text;
- Dead as a doornail → crimson-text, plus the crimson seal.

**Rules:**
- No purple, no cyan, no neon gradients.
- Fonts are self-hosted with @fontsource: Cormorant Garamond 500/600/700 for headings and the certificate only; Inter 400/500/600 for body text (at least 16px); JetBrains Mono 400 for versions and code. Import them in `main.tsx`.

### Effects (CSS and inline SVG only; no image assets except og.png)

- **Fog:** two layered radial gradients drifting slowly (60 s loop). Opacity at most 0.15, `pointer-events: none`, `aria-hidden="true"`.
- **Candle flicker:** a subtle irregular amber glow (keyframes, about 3 s) on the H1 and the seal.
- **Score dial:** an SVG ring that animates 0 → score in 1.2 s.
- **Wax seal:** a crimson SVG disc with bone text on a circular path, rotated −8°.
- **Tombstones:** CSS shapes with rounded tops in charcoal, with bone "engraved" text.
- **"IT'S ALIVE":** letters flicker in once with an amber glow.
- **`prefers-reduced-motion: reduce`:** no fog drift and no flicker; the dial shows its final value at once; "IT'S ALIVE" appears without animation.

### Accessibility

- Meet WCAG 2.2 AA. Use only the contrast pairs above.
- Every interactive element has a 2px amber `focus-visible` outline with a 2px offset.
- Add a skip link, landmarks (header, nav, main, footer) and one `h1` per page.
- The loader and status messages use `aria-live="polite"`; errors use `role="alert"`.
- The dial is `role="img"` with `aria-label="Death Score 72 of 100, Zombie"`.
- Tabs use proper `tablist`/`tab` roles with arrow keys.
- Every input has a visible label. Targets are at least 24×24 px. Meaning is never shown by colour alone.

### Copy tone

- Spooky first, plain second. Every themed term shows its plain meaning (subtitle or tooltip) where it first appears:

| Term | Plain meaning |
|---|---|
| Exhume | Analyse a repo |
| Death Certificate | Health report |
| Death Score | 0 = healthy, 100 = dead |
| Cause of death | Main problem |
| Prepare the body | Runtime, CI and lockfile |
| Exorcise | Remove or replace dead packages |
| Heal | Fix known vulnerabilities |
| Raise the bones | Upgrade major versions |
| Breathe | Build and test |
| Quarantine | Can't be fixed automatically |
| Graveyard | Your past analyses |
| Resurrection kit | Kiro spec, steering and hook (zip) |

- Respect maintainers. Never mock a project. Obituaries are affectionate, and deprecations are described as deliberate decisions by the maintainers.

**Error copy, exact:**

| Code (status) | Message |
|---|---|
| INVALID_INPUT (400) | "That's not a repo name. Try owner/repo." |
| NOT_FOUND (404) | "No grave found at that address." |
| NO_MANIFEST (422) | "No package.json at the root — Necromancer reads JavaScript repos." |
| TOO_LARGE (422) | "Too big to examine here (over 150 direct dependencies or a very large package.json). Try the sandbox with a smaller one." |
| RATE_LIMITED (429) | "The spirits are tired (GitHub rate limit). Try a featured repo or the sandbox." |
| UPSTREAM (503) / TIMEOUT (504) | "The underworld is slow. Try again." |
| network failure | "Lost contact with the underworld. Check your connection and try again." |
| INTERNAL (500) | "Something broke on our side. Try again." |

## B14. API (`apps/api`, Lambda Function URL, payload format 2.0)

`apps/api/src/handler.ts` exports `handler(event)`. It routes on `event.requestContext.http.method` and `event.rawPath`. CloudFront forwards paths unchanged.

| Route | Behaviour |
|---|---|
| `GET /api/health` | 200 `{ "ok": true, "version": GIT_SHA or "dev", "time": ISO }`, `Cache-Control: no-store`. |
| `GET /api/autopsy?repo=owner/name` | Validate: the security.md regex, no `..`. Then `buildWorld(repo, { token: process.env.GITHUB_TOKEN, now })` → `autopsy(world, now)` → 200 `AutopsyResult`, `Cache-Control: public, max-age=300, s-maxage=3600`. Uses the sources' in-memory cache (B9). |
| `POST /api/autopsy-manifest` | Body `{"packageJson":"<text>"}` (base64-decode if `isBase64Encoded`), at most 100 KB, else TOO_LARGE. `buildWorldFromManifest(text, { now })` → `autopsy` → 200, `Cache-Control: no-store`. |
| `POST /mcp` | B11 `dispatch`, with a context built from the same functions. |
| `GET` / `DELETE /mcp` | 405, `Allow: POST`. |
| known path, wrong method | 405 with `Allow`. |
| anything else | 404 `{"error":{"code":"NOT_FOUND","message":"No such route."}}` |

**Errors.**
- Body: `{"error":{"code","message"}}`, with `Content-Type: application/json` and `Cache-Control: no-store`.
- Status map:

| Code | Status |
|---|---|
| INVALID_INPUT | 400 |
| NOT_FOUND | 404 |
| NO_MANIFEST | 422 |
| TOO_LARGE | 422 |
| RATE_LIMITED | 429, with `Retry-After` in seconds (from GitHub's `retry-after` or `x-ratelimit-reset`) |
| UPSTREAM | 503 |
| TIMEOUT | 504 |
| any other exception | 500 INTERNAL; log the stack |

- `message` uses the B13 copy.

**Logging.**
- One JSON line per request: `{t, method, path, repo?, status, ms, cache: "hit"|"miss", code?}`.
- Never log tokens, IP addresses, user agents or request bodies.

**Security.**
- Same rules as security.md: validate all input; encode npm names; use only the 5 allowed outbound hosts.
- Never return or log `GITHUB_TOKEN`.
- No CORS headers: the site and the API share one CloudFront origin.
- The raw Function URL is public too (`AuthType NONE`) and applies the same validation. That is accepted and documented.
- The account's Lambda concurrency limit (10) caps cost and abuse.

**Timeouts.** The 25 s sources deadline (B9) answers TIMEOUT before Lambda's 30 s and CloudFront's 30 s.

**Local dev.**
- `apps/api/src/local.ts` is a `node:http` server on `:8787`. It turns each request into a v2 event and calls `handler`.
- Root script `dev:api` runs `node scripts/bundle.mjs local && node .cache/local.cjs` (B18 is the source of truth for scripts and bundling).
- `dev:web` runs Vite, whose `server.proxy` sends `/api` and `/mcp` to `http://localhost:8787`.
- Run them in two terminals. Add no new dependency for this.

**Tests** (`apps/api/src/handler.test.ts`, with `buildWorld` mocked):
- every route and its status;
- the error mapping;
- the 100 KB limit;
- `Cache-Control` per route;
- 405 with `Allow`;
- the health version;
- no token in any log line.

## N3 Night scope

- **Cut:** Kiro Power (B12), the demo resurrection on video, graveyard, H4, bugfix spec, blog, social post. **Could:** MCP server, UI polish, CI.
- **Planner-lite:** phases 0–4, minimal safe version and quarantine stay; **no peer SCC/Tarjan grouping** (each dep is its own group; a peer conflict goes to quarantine with reason `peer-conflict`).
- **Node data:** use only the committed snapshot `packages/sources/src/data/nodejs-eol.json` (no live endoflife.date call).
- **Video (B23):** drop the Power/MCP line unless built; replace the 2:30 climax with the kit opening in Kiro and the first tasks running (real footage only).

**S1N — Spec 1 (Feature, Requirements-first)**
```
Create a feature spec named "autopsy-engine" for Necromancer. Read #docs/brief.md sections "B4 Contracts", "B5 Death Score", "B6 Planner", "B7 Book of the Dead", "B8 Correctness properties", "B9 Data sources", "B10 Kit format" and "N3 Night scope"; where they differ, N3 wins.
Scope:
- packages/core: model types; parsers for package.json, .nvmrc, .node-version, engines.node and .travis.yml; findings; Death Score; death certificate; planner-lite (phases 0–4, minimal safe version, quarantine, no peer SCC grouping); specgen (requirements.md, design.md, tasks.md with traceability) and kit.
- packages/sources: GitHub, npm registry and OSV clients that build the World; Node release data from the committed snapshot packages/sources/src/data/nodejs-eol.json.
Constraints: packages/core is pure (no I/O, `now` injected); every fetch has an 8 s timeout, 1 retry and concurrency 8, with typed SourceError failures; no new dependencies; acceptance criteria in EARS.
Correctness properties (fast-check), at least: determinism and permutation invariance; score is an integer 0–100 and monotone; OSV range evaluation matches a brute-force oracle; package.json round-trip keeps key order; minimal safe version matches an oracle; every finding is fixed by a step or quarantined.
Tests next to the code: *.test.ts for unit tests, *.pbt.test.ts for properties.
```

**S2N — Spec 2 (Quick spec)**
```
Create a quick spec named "necropolis-web" for Necromancer. Read #docs/brief.md sections "B13 Web app", "B14 API" and "N3 Night scope", and .kiro/steering/ui-design.md. Skip /graveyard and POST /mcp.
Build:
- apps/web: Vite + React + TypeScript + Tailwind v4 + react-router. Routes: /, /autopsy/:owner/:repo, /sandbox, /about. Death certificate with score dial and projected score; plan timeline; spec preview tabs; "Download kit" zip with fflate; sandbox for a pasted package.json; a "Seed demo data" button that loads /featured.
- apps/api: Lambda Function URL handler for GET /api/health, GET /api/autopsy?repo=owner/name and POST /api/autopsy-manifest, replacing the stub; plus a local dev server.
Use the contracts in packages/core/src/model. Do not touch infra/, scripts/, .github/ or docs/. No new dependencies.
```

