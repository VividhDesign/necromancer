import semver from 'semver';
import type { NodeCycle, RepoFiles } from '../model/index.js';

export interface DeclaredRuntime { raw: string | null; major: string | null /* "22" or "0.12" */; source: string | null }

function cycleFor(spec: string, cycles: NodeCycle[]): string | null {
  let s = spec.trim().replace(/^v/i, '');
  if (!s) return null;
  const lts = /^lts\/(.+)$/i.exec(s);
  if (lts) {
    const name = lts[1]!.toLowerCase();
    if (name === '*') return null;
    const c = cycles.find((x) => x.codename?.toLowerCase() === name);
    return c ? c.cycle : null;
  }
  if (['node', 'stable', 'latest', 'current', 'system'].includes(s.toLowerCase())) return null;
  const m = /^(\d+)(?:\.(\d+))?/.exec(s);
  if (!m) return null;
  const major = Number(m[1]);
  if (major === 0) return m[2] !== undefined ? `0.${Number(m[2])}` : null;
  return String(major);
}

function travisNode(yml: string, cycles: NodeCycle[]): { raw: string; major: string } | null {
  const lines = yml.split(/\r?\n/);
  const values: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^node_js\s*:\s*(.*)$/.exec(lines[i]!);
    if (!m) continue;
    const inline = m[1]!.trim();
    if (inline.startsWith('[')) values.push(...inline.replace(/[[\]]/g, '').split(','));
    else if (inline) values.push(inline);
    else {
      for (let j = i + 1; j < lines.length; j++) {
        const item = /^\s*-\s*(.+)$/.exec(lines[j]!);
        if (item) values.push(item[1]!);
        else if (lines[j]!.trim() !== '') break;
      }
    }
  }
  let best: { raw: string; major: string; n: number } | null = null;
  for (const v of values) {
    const raw = v.trim().replace(/^['"]|['"]$/g, '');
    const major = cycleFor(raw, cycles);
    if (!major) continue;
    const n = Number(major);
    if (!best || n > best.n) best = { raw, major, n };
  }
  return best ? { raw: best.raw, major: best.major } : null;
}

/** B5 declared runtime: .nvmrc, .node-version, .travis.yml node_js, engines.node — first answer wins. */
export function declaredRuntime(files: RepoFiles, enginesNode: string | null, cycles: NodeCycle[]): DeclaredRuntime {
  const firstLine = (t: string | null) => (t ?? '').split(/\r?\n/)[0]!.trim();
  if (files.nvmrc !== null && firstLine(files.nvmrc)) {
    const raw = firstLine(files.nvmrc);
    const major = cycleFor(raw, cycles);
    if (major) return { raw, major, source: '.nvmrc' };
  }
  if (files.nodeVersion !== null && firstLine(files.nodeVersion)) {
    const raw = firstLine(files.nodeVersion);
    const major = cycleFor(raw, cycles);
    if (major) return { raw, major, source: '.node-version' };
  }
  if (files.travisYml) {
    const t = travisNode(files.travisYml, cycles);
    if (t) return { raw: t.raw, major: t.major, source: '.travis.yml' };
  }
  if (enginesNode && semver.validRange(enginesNode)) {
    const min = semver.minVersion(enginesNode);
    if (min) {
      const major = min.major === 0 ? `0.${min.minor}` : String(min.major);
      return { raw: enginesNode, major, source: 'engines.node' };
    }
  }
  return { raw: null, major: null, source: null };
}

const numOf = (c: string) => Number(c);
const isEolOn = (c: NodeCycle, now: Date) => typeof c.eol === 'string' && c.eol <= now.toISOString().slice(0, 10);

export function isRuntimeEol(major: string, cycles: NodeCycle[], now: Date): boolean {
  const c = cycles.find((x) => x.cycle === major);
  if (c) return isEolOn(c, now);
  const supported = cycles.filter((x) => !isEolOn(x, now)).map((x) => numOf(x.cycle));
  if (supported.length === 0) return true;
  return numOf(major) < Math.min(...supported);
}

export function eolDate(major: string, cycles: NodeCycle[]): string | null {
  const c = cycles.find((x) => x.cycle === major);
  return c && typeof c.eol === 'string' ? c.eol : null;
}

/** Highest cycle whose LTS started on or before now and that is not EOL on now. */
export function targetRuntime(cycles: NodeCycle[], now: Date): string {
  const day = now.toISOString().slice(0, 10);
  const ok = cycles.filter((c) => typeof c.lts === 'string' && c.lts <= day && !isEolOn(c, now)).sort((a, b) => numOf(b.cycle) - numOf(a.cycle));
  return ok[0]?.cycle ?? '24';
}
