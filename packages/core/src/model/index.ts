// Contracts from docs/brief.md B4. Plain JSON-serialisable data.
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
export class SourceError extends Error {
  code: SourceErrorCode; source: string; status?: number; retryAfter?: number;
  constructor(code: SourceErrorCode, source: string, message: string, status?: number, retryAfter?: number) {
    super(message); this.name = 'SourceError'; this.code = code; this.source = source; this.status = status; this.retryAfter = retryAfter;
  }
}
