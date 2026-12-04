import type { DeathLabel, ScoreFactors, Severity } from '../model/index.js';

export const WEIGHTS: ScoreFactors = { stale: 20, archived: 10, deprecated: 20, vulns: 25, majors: 10, runtime: 10, tooling: 5 };
export const FACTOR_ORDER: (keyof ScoreFactors)[] = ['vulns', 'deprecated', 'stale', 'runtime', 'archived', 'majors', 'tooling'];
export const SEVERITY_WEIGHT: Record<Severity, number> = { CRITICAL: 0.5, HIGH: 0.3, MODERATE: 0.15, LOW: 0.05, UNKNOWN: 0.1 };
const YEAR_MS = 365.25 * 86_400_000;

export const yearsSince = (iso: string, now: Date): number => Math.max(0, (now.getTime() - Date.parse(iso)) / YEAR_MS);
export const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

export function deathScore(f: ScoreFactors): number {
  let s = 0;
  for (const k of FACTOR_ORDER) s += WEIGHTS[k] * clamp01(f[k]);
  return Math.min(100, Math.max(0, Math.round(s)));
}

export function labelFor(score: number): DeathLabel {
  if (score < 20) return 'Alive';
  if (score < 40) return 'Pale';
  if (score < 60) return 'Undead';
  if (score < 80) return 'Zombie';
  return 'Dead as a doornail';
}
