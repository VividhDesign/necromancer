import type { Certificate, Plan, ScoreFactors, World } from '../model/index.js';
import type { Analysis } from './analyze.js';
import { FACTOR_ORDER, WEIGHTS, deathScore, labelFor, yearsSince } from './score.js';
import { eolDate } from './runtime.js';

export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function phrase(k: keyof ScoreFactors, a: Analysis, world: World, now: Date): string {
  switch (k) {
    case 'vulns': {
      const c = a.distinctVulns.filter((v) => v.severity === 'CRITICAL').length;
      const h = a.distinctVulns.filter((v) => v.severity === 'HIGH').length;
      return `Acute poisoning: ${a.distinctVulns.length} known vulnerabilities (${c} critical, ${h} high)`;
    }
    case 'deprecated':
      return `Organ failure: ${a.deprecatedDeps.length} deprecated dependencies (${a.deprecatedDeps.slice(0, 2).join(', ')})`;
    case 'stale':
      return `Neglect: no commit for ${world.repo ? yearsSince(world.repo.pushedAt, now).toFixed(1) : '0.0'} years`;
    case 'runtime': {
      if (a.runtime.major === null) return 'Old age: no Node version was ever declared';
      const eol = eolDate(a.runtime.major, world.nodeCycles);
      return `Old age: built for Node ${a.runtime.major}, end-of-life since ${eol ?? 'an unknown date'}`;
    }
    case 'archived':
      return 'Buried by its owner: the repository is archived';
    case 'majors': {
      const sum = a.deps.reduce((s, d) => s + d.majorsBehind, 0);
      return `Atrophy: dependencies are ${sum} major versions behind`;
    }
    case 'tooling':
      if (a.ciDead === 1) return 'No heartbeat: CI on Travis (travis-ci.org shut down in June 2021)';
      if (a.ciDead > 0 && a.noLockfile) return 'No heartbeat: no CI and no lockfile';
      if (a.ciDead > 0) return 'No heartbeat: no CI';
      return 'No heartbeat: no lockfile';
  }
}

const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);

export function makeCertificate(world: World, a: Analysis, plan: Plan, projectedFactors: ScoreFactors, now: Date): Certificate {
  const repoName = world.repo ? world.repo.fullName : 'sandbox';
  const score = deathScore(a.factors);
  const ranked = FACTOR_ORDER.map((k, i) => ({ k, v: WEIGHTS[k] * a.factors[k], i })).sort((x, y) => y.v - x.v || x.i - y.i);
  let cause = 'Still breathing';
  let contributing: string[] = [];
  if (score >= 20) {
    cause = phrase(ranked[0]!.k, a, world, now);
    contributing = ranked.slice(1).filter((r) => r.v >= 1).slice(0, 3).map((r) => phrase(r.k, a, world, now));
  }
  const born = day(world.repo?.createdAt);
  const lastBreath = day(world.repo?.pushedAt);
  const depCount = a.deps.length;
  const deadCount = a.deprecatedDeps.length;
  const vulnCount = a.distinctVulns.length;
  const name = world.repo?.name ?? 'sandbox';
  const causeLower = cause.charAt(0).toLowerCase() + cause.slice(1);
  let obituary: string;
  if (!world.repo) {
    obituary = `A nameless manifest, found in the sandbox. ${depCount} dependencies, ${deadCount} dead, ${vulnCount} curses. Cause of death: ${cause}.`;
  } else {
    const t = fnv1a32(repoName) % 3;
    const years = yearsSince(world.repo.pushedAt, now).toFixed(1);
    if (t === 0) obituary = `${name} was born on ${born ?? 'an unknown date'} and drew its last breath on ${lastBreath ?? 'an unknown date'}. It leaves behind ${depCount} dependencies, ${deadCount} of them already dead. Cause of death: ${cause}. The ritual is prepared.`;
    else if (t === 1) obituary = `Here lies ${name}. It served ${world.repo.stars} stargazers faithfully until ${causeLower}. It has been silent for ${years} years. With ${plan.steps.length} steps, it may walk again.`;
    else obituary = `${name} (${born ? born.slice(0, 4) : 'unknown'}–${lastBreath ? lastBreath.slice(0, 4) : 'unknown'}). Last seen running Node ${a.runtime.major ?? 'unknown'}. ${vulnCount} curses linger in its bones. Necromancer believes it can rise again.`;
  }
  // The projection never claims to be worse than today (a replacement can be a few majors behind its own latest).
  const projectedScore = Math.min(score, deathScore(projectedFactors));
  return { repo: repoName, score, label: labelFor(score), factors: a.factors, born, lastBreath, causeOfDeath: cause, contributing, obituary,
    projectedScore, projectedLabel: labelFor(projectedScore) };
}
