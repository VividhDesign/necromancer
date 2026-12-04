// Same rules as scripts/check-traceability.mjs (B10 traceability).
import type { TaskItem } from '../model/index.js';

const REQ_HEADING = /^#{2,4}\s+Requirement\s+(\d+)\b/;
const CRITERION = /^\s*(\d+)\.\s+\S/;
const TASK = /^(\s*)- \[( |x|X|-)\](\*?)\s+(\d+(?:\.\d+)*)\.?\s+(.*)$/;
const LOOSE_TASK = /^\s*- \[[^\]]*\]/;
const REFS = /_?Requirements?:\s*([0-9.,\s]+?)_?\s*$/;

export function parseRequirements(text: string): { reqs: Set<string>; ids: Set<string> } {
  const ids = new Set<string>();
  const reqs = new Set<string>();
  let current: string | null = null;
  let inCriteria = false;
  for (const line of text.split(/\r?\n/)) {
    const h = REQ_HEADING.exec(line);
    if (h) { current = h[1]!; reqs.add(current); inCriteria = false; continue; }
    if (/^#{1,4}\s/.test(line)) { inCriteria = /acceptance criteria/i.test(line); if (/^#{1,2}\s/.test(line)) current = null; continue; }
    if (/acceptance criteria/i.test(line)) { inCriteria = true; continue; }
    if (current && inCriteria) {
      const c = CRITERION.exec(line);
      if (c) ids.add(`${current}.${c[1]}`);
    }
  }
  return { reqs, ids };
}

export function checkTraceability(requirementsText: string, tasksText: string, opts: { strict?: boolean } = {}): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { reqs, ids } = parseRequirements(requirementsText);
  const covered = new Set<string>();
  const seen = new Set<string>();
  tasksText.split(/\r?\n/).forEach((line, i) => {
    const t = TASK.exec(line);
    if (!t) {
      if (LOOSE_TASK.test(line)) errors.push(`tasks.md:${i + 1}: malformed checkbox: ${line.trim()}`);
    } else {
      if (seen.has(t[4]!)) errors.push(`tasks.md:${i + 1}: duplicate task id ${t[4]}`);
      seen.add(t[4]!);
    }
    const r = REFS.exec(line);
    if (r) {
      for (const ref of r[1]!.split(/[,\s]+/).map((x) => x.replace(/\.$/, '')).filter(Boolean)) {
        if (/^\d+$/.test(ref)) {
          if (!reqs.has(ref)) errors.push(`tasks.md:${i + 1}: unknown requirement ${ref}`);
          for (const id of ids) if (id.startsWith(ref + '.')) covered.add(id);
        } else if (ids.has(ref)) covered.add(ref);
        else errors.push(`tasks.md:${i + 1}: unknown requirement ${ref}`);
      }
    }
  });
  for (const id of [...ids].sort()) if (!covered.has(id)) (opts.strict ? errors : warnings).push(`criterion ${id} is not covered by any task`);
  return { errors, warnings };
}

/** Structure-only task tree parser (bullet detail lines are ignored). */
export function parseTasks(text: string): TaskItem[] {
  const root: TaskItem[] = [];
  const stack: { indent: number; item: TaskItem }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = TASK.exec(line);
    if (t) {
      const indent = t[1]!.length;
      const item: TaskItem = { id: t[4]!, title: t[5]!.trim(), done: t[2] === 'x' || t[2] === 'X', optional: t[3] === '*', requirements: [], children: [] };
      while (stack.length && stack[stack.length - 1]!.indent >= indent) stack.pop();
      (stack.length ? stack[stack.length - 1]!.item.children : root).push(item);
      stack.push({ indent, item });
      continue;
    }
    const r = REFS.exec(line);
    if (r && stack.length) stack[stack.length - 1]!.item.requirements = r[1]!.split(/[,\s]+/).map((x) => x.replace(/\.$/, '')).filter(Boolean);
  }
  return root;
}

export function renderTasks(items: TaskItem[], details: Record<string, string[]> = {}, depth = 0): string {
  const pad = '  '.repeat(depth);
  let out = '';
  for (const t of items) {
    out += `${pad}- [${t.done ? 'x' : ' '}]${t.optional ? '*' : ''} ${t.id}. ${t.title}\n`;
    for (const d of details[t.id] ?? []) out += `${pad}  - ${d}\n`;
    if (t.requirements.length) out += `${pad}  - _Requirements: ${t.requirements.join(', ')}_\n`;
    if (t.children.length) out += renderTasks(t.children, details, depth + 1);
  }
  return out;
}
