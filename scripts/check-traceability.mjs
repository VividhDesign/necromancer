#!/usr/bin/env node
// Checks Kiro spec traceability: every task's _Requirements:_ refs exist, task ids are unique,
// checkboxes are well-formed. Uncovered acceptance criteria are warnings (errors with --strict).
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REQ_HEADING = /^#{2,4}\s+Requirement\s+(\d+)\b/;
const CRITERION = /^\s*(?:(\d+)\.)?(\d+)\.?\s+\S/; // "1. text" or "1.1 text"
const TASK = /^\s*- \[( |x|X|-|~)\]\*?\s+(\d+(?:\.\d+)*)\.?\s+\S/;
const LOOSE_TASK = /^\s*- \[[^\]]*\]/;
const REFS = /_?Requirements?:\s*([0-9.,\s]+?)_?\s*$/;

export function parseRequirements(text) {
  const ids = new Set();
  const reqs = new Set();
  let current = null;
  let inCriteria = false;
  for (const line of text.split(/\r?\n/)) {
    const h = line.match(REQ_HEADING);
    if (h) { current = h[1]; reqs.add(current); inCriteria = false; continue; }
    if (/^#{1,4}\s/.test(line)) { if (!/acceptance criteria/i.test(line)) inCriteria = false; else inCriteria = true; if (/^#{1,2}\s/.test(line)) current = null; continue; }
    if (/acceptance criteria/i.test(line)) { inCriteria = true; continue; }
    if (current && inCriteria) {
      const c = line.match(CRITERION);
      if (c && (!c[1] || c[1] === current)) ids.add(`${current}.${c[2]}`);
    }
  }
  return { reqs, ids };
}

export function checkSpecText(requirementsText, tasksText, { strict = false } = {}) {
  const errors = [];
  const warnings = [];
  const { reqs, ids } = parseRequirements(requirementsText ?? '');
  const covered = new Set();
  const seen = new Set();
  const lines = (tasksText ?? '').split(/\r?\n/);
  lines.forEach((line, i) => {
    const t = line.match(TASK);
    if (!t) {
      if (LOOSE_TASK.test(line)) errors.push(`tasks.md:${i + 1}: malformed checkbox: ${line.trim()}`);
    } else {
      const id = t[2];
      if (seen.has(id)) errors.push(`tasks.md:${i + 1}: duplicate task id ${id}`);
      seen.add(id);
    }
    const r = line.match(REFS);
    if (r) {
      for (const ref of r[1].split(/[,\s]+/).map((x) => x.replace(/\.$/, '')).filter(Boolean)) {
        if (/^\d+$/.test(ref)) {
          if (!reqs.has(ref)) errors.push(`tasks.md:${i + 1}: unknown requirement ${ref}`);
          for (const id of ids) if (id.startsWith(ref + '.')) covered.add(id);
        } else if (ids.has(ref)) {
          covered.add(ref);
        } else {
          errors.push(`tasks.md:${i + 1}: unknown requirement ${ref}`);
        }
      }
    }
  });
  for (const id of [...ids].sort()) {
    if (!covered.has(id)) (strict ? errors : warnings).push(`criterion ${id} is not covered by any task`);
  }
  return { errors, warnings };
}

function main(argv) {
  const strict = argv.includes('--strict');
  const root = argv.find((a) => !a.startsWith('--')) ?? '.kiro/specs';
  if (!existsSync(root)) { console.log(`no specs at ${root}`); return 0; }
  let failed = 0;
  for (const name of readdirSync(root).sort()) {
    const dir = join(root, name);
    if (!statSync(dir).isDirectory()) continue;
    const req = join(dir, 'requirements.md');
    const tasks = join(dir, 'tasks.md');
    if (!existsSync(tasks)) { console.log(`${name}: no tasks.md yet`); continue; }
    const { errors, warnings } = checkSpecText(existsSync(req) ? readFileSync(req, 'utf8') : '', readFileSync(tasks, 'utf8'), { strict });
    for (const w of warnings) console.log(`WARN  ${name}: ${w}`);
    for (const e of errors) console.log(`ERROR ${name}: ${e}`);
    console.log(`${name}: ${errors.length} error(s), ${warnings.length} warning(s)`);
    failed += errors.length;
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
