import type { AutopsyResult, Step, TaskItem } from '../model/index.js';
import { PHASES } from '../model/index.js';
import { renderTasks } from './trace.js';

export { checkTraceability, parseTasks, renderTasks, parseRequirements } from './trace.js';

export function slugOf(repo: string): string {
  if (repo === 'sandbox') return 'sandbox';
  return repo.replace('/', '-').toLowerCase().replace(/[^a-z0-9-]/g, '-');
}

function describe(s: Step): string {
  const a = s.action;
  switch (a.type) {
    case 'set-runtime': return `pin Node ${a.to} LTS in .nvmrc and engines.node`;
    case 'replace-ci': return `run CI on GitHub Actions (was ${a.from === 'travis' ? 'Travis' : 'nothing'})`;
    case 'add-lockfile': return 'commit a package-lock.json';
    case 'replace': return `replace ${a.dep} with ${a.with}@${a.range}`;
    case 'remove': return `remove ${a.dep}`;
    case 'bump': return `upgrade ${a.dep} from ${a.from} to ${a.to} (${a.range})`;
    case 'breathe': return 'verify the resurrected repository';
  }
}

function criterion(s: Step, r: AutopsyResult): string {
  const a = s.action;
  switch (a.type) {
    case 'set-runtime': return `THE SYSTEM SHALL declare Node ${a.to} in .nvmrc and engines.node`;
    case 'replace-ci': return 'WHEN a commit is pushed THE SYSTEM SHALL run install, build and test on GitHub Actions';
    case 'add-lockfile': return 'WHEN dependencies are installed THE SYSTEM SHALL use a committed package-lock.json';
    case 'replace': return `THE SYSTEM SHALL replace ${a.dep} with ${a.with}`;
    case 'remove': return `THE SYSTEM SHALL NOT depend on ${a.dep}`;
    case 'bump': {
      if (s.phase === 1) {
        const ids = s.fixes.filter((f) => f.startsWith('vulnerable:')).map((f) => f.split(':').slice(2).join(':'));
        return `WHEN dependencies are installed THE SYSTEM SHALL NOT include ${a.dep}@${a.from}, affected by ${ids.join(', ')}`;
      }
      return `WHEN dependencies are installed THE SYSTEM SHALL resolve ${a.dep} to ${a.to}`;
    }
    case 'breathe': return `THE SYSTEM SHALL pass \`${r.plan.verify}\``;
  }
}

interface ReqBlock { n: number; phase: number; criteria: { text: string; group: string }[] }

function buildReqs(r: AutopsyResult): ReqBlock[] {
  const blocks: ReqBlock[] = [];
  let n = 0;
  for (let phase = 0; phase <= 4; phase++) {
    const steps = r.plan.steps.filter((s) => s.phase === phase);
    if (!steps.length) continue;
    const block: ReqBlock = { n: ++n, phase, criteria: [] };
    if (phase === 4) {
      block.criteria.push({ text: `WHEN the plan is complete THE SYSTEM SHALL pass \`${r.plan.verify}\` with exit code 0`, group: 'breathe' });
      block.criteria.push({ text: 'THE SYSTEM SHALL NOT downgrade any dependency below its resolved version', group: 'breathe' });
      block.criteria.push({ text: `THE SYSTEM SHALL document ${r.plan.quarantine.length} quarantined dependencies in RESURRECTION.md`, group: 'breathe' });
    } else if (phase === 1) {
      const groups = [...new Set(steps.map((s) => s.group))];
      for (const g of groups) block.criteria.push({ text: steps.filter((s) => s.group === g).map((s) => criterion(s, r)).join('; and '), group: g });
    } else {
      for (const s of steps) block.criteria.push({ text: criterion(s, r), group: s.group });
    }
    blocks.push(block);
  }
  return blocks;
}

const STORY: Record<number, string> = {
  0: 'I want the repository on a supported Node runtime with working CI and a lockfile, so that every later change is verified',
  1: 'I want dead and vulnerable dependencies cast out, so that the project is safe to install',
  2: 'I want dependencies upgraded within their release lines, so that fixes arrive without breaking changes',
  3: 'I want dependencies raised across breaking releases one group at a time, so that each break is isolated',
  4: 'I want the resurrected project to build and pass its tests, so that I can trust it',
};

export function renderSpec(r: AutopsyResult, siteUrl: string): { requirements: string; design: string; tasks: string } {
  const c = r.certificate;
  const blocks = buildReqs(r);
  // ---- requirements.md ----
  let req = `# Requirements Document\n\n## Introduction\n\n`;
  req += `Resurrect ${c.repo}. Necromancer's autopsy on ${r.generatedAt.slice(0, 10)} gave a Death Score of ${c.score} (${c.label}); cause of death: ${c.causeOfDeath}. `;
  req += `The plan is projected to bring it to ${c.projectedScore} (${c.projectedLabel}). Data sources: GitHub, the npm registry, OSV.dev and endoflife.date.\n\n## Requirements\n`;
  for (const b of blocks) {
    req += `\n### Requirement ${b.n}: ${PHASES[b.phase]}\n\n**User Story:** As a maintainer, ${STORY[b.phase]}.\n\n#### Acceptance Criteria\n\n`;
    b.criteria.forEach((cr, i) => { req += `${i + 1}. ${cr.text}\n`; });
  }
  // ---- tasks.md ----
  const tasks: TaskItem[] = [];
  const details: Record<string, string[]> = {};
  blocks.forEach((b, bi) => {
    const top: TaskItem = { id: String(bi + 1), title: PHASES[b.phase]!, done: false, optional: false, requirements: [], children: [] };
    const groups = [...new Set(r.plan.steps.filter((s) => s.phase === b.phase).map((s) => s.group))];
    groups.forEach((g, gi) => {
      const id = `${bi + 1}.${gi + 1}`;
      const steps = r.plan.steps.filter((s) => s.group === g);
      const refs = b.criteria.map((cr, i) => (cr.group === g ? `${b.n}.${i + 1}` : null)).filter((x): x is string => x !== null);
      const title = g === 'P0' ? 'Prepare the runtime, CI and lockfile' : g === 'heal' ? 'Heal within release lines' : g === 'breathe' ? 'Breathe: verify and re-run the autopsy' : g.startsWith('X:') ? `Exorcise ${g.slice(2)}` : `Raise ${steps.map((s) => ('dep' in s.action ? s.action.dep : '')).join(', ')}`;
      top.children.push({ id, title, done: false, optional: false, requirements: refs, children: [] });
      const d = steps.map((s) => `${s.id}: ${describe(s)}`);
      if (g === 'breathe') d.push(`Re-run the autopsy at ${siteUrl}/autopsy/${c.repo}`);
      d.push(`Run \`${r.plan.verify}\`; fix only what this step broke`);
      details[id] = d;
    });
    tasks.push(top);
  });
  const tasksMd = `# Implementation Plan\n\n${renderTasks(tasks, details)}`;
  // ---- design.md ----
  let design = `# Design Document\n\n## Overview\n\nA phased resurrection of ${c.repo}: ${r.plan.steps.length} steps, ${r.plan.quarantine.length} quarantined dependencies, target runtime Node ${r.plan.runtime}.\n\n`;
  design += '## Phases\n\n```mermaid\nflowchart LR\n';
  const present = blocks.map((b) => b.phase);
  present.forEach((p, i) => { design += `  P${p}["${PHASES[p]}"]${i + 1 < present.length ? ` --> P${present[i + 1]}` : ''}\n`; });
  design += '```\n\n## Dependency changes\n\n| Dependency | From | To | Phase | Why |\n|---|---|---|---|---|\n';
  for (const s of r.plan.steps) {
    const a = s.action;
    if (a.type === 'bump') design += `| ${a.dep} | ${a.from} | ${a.to} | ${PHASES[s.phase]} | ${s.reason.replace(/\|/g, '/')} |\n`;
    if (a.type === 'replace') design += `| ${a.dep} → ${a.with} | — | ${a.withVersion} | ${PHASES[s.phase]} | ${a.guide.replace(/\|/g, '/')} |\n`;
    if (a.type === 'remove') design += `| ${a.dep} | — | removed | ${PHASES[s.phase]} | ${a.guide.replace(/\|/g, '/')} |\n`;
  }
  design += '\n## Quarantine\n\n';
  design += r.plan.quarantine.length ? '| Dependency | Reason | Findings |\n|---|---|---|\n' + r.plan.quarantine.map((q) => `| ${q.dep} | ${q.reason} | ${q.findings.join(', ')} |`).join('\n') + '\n' : 'Nothing is quarantined.\n';
  const breaking = r.plan.steps.filter((s) => s.action.type === 'bump' && s.action.breaking);
  if (breaking.length) {
    design += '\n## Breaking upgrades\n\n';
    for (const s of breaking) if (s.action.type === 'bump') design += `- **${s.action.dep} ${s.action.from} → ${s.action.to}**: read the changelog before upgrading; https://www.npmjs.com/package/${s.action.dep}?activeTab=versions\n`;
  }
  design += `\n## Correctness properties\n\n1. No dependency is downgraded below its resolved version.\n2. No known-vulnerable version remains outside quarantine.\n3. \`${r.plan.verify}\` passes after every task.\n`;
  design += `\n## Testing strategy\n\nRun the verify command after every task. If the repository has no tests, the first task adds a smoke test that loads the main entry point.\n`;
  return { requirements: req, design, tasks: tasksMd };
}
