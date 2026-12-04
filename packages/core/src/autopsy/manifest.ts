// Order-preserving package.json parser. Plain JSON.parse moves integer-like keys ("123") to the front,
// so objects are kept as ordered entry lists. serializeManifest(parseManifest(s)) === s for
// JSON.stringify-style text with 2-space, 4-space or tab indent (B8 P10a).

export type JVal = string | number | boolean | null | JRaw | JVal[] | JObj;
export interface JRaw { raw: string }                 // a number kept as written (e.g. 1.0)
export interface JObj { entries: [string, JVal][] }
export interface Manifest { root: JObj; indent: string; finalNewline: boolean }

export const DEP_SECTIONS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'] as const;
export type DepSection = (typeof DEP_SECTIONS)[number];

function isObj(v: JVal | undefined): v is JObj {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && 'entries' in v;
}

class Parser {
  i = 0;
  constructor(private s: string) {}
  ws() { while (this.i < this.s.length && ' \t\n\r'.includes(this.s[this.i]!)) this.i++; }
  fail(msg: string): never { throw new SyntaxError(`${msg} at ${this.i}`); }
  value(): JVal {
    this.ws();
    const c = this.s[this.i];
    if (c === '{') return this.object();
    if (c === '[') return this.array();
    if (c === '"') return this.string();
    if (this.s.startsWith('true', this.i)) { this.i += 4; return true; }
    if (this.s.startsWith('false', this.i)) { this.i += 5; return false; }
    if (this.s.startsWith('null', this.i)) { this.i += 4; return null; }
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(this.s.slice(this.i));
    if (!m) this.fail('unexpected token');
    this.i += m[0].length;
    return { raw: m[0] };
  }
  string(): string {
    const start = this.i;
    this.i++;
    while (this.i < this.s.length && this.s[this.i] !== '"') { if (this.s[this.i] === '\\') this.i++; this.i++; }
    if (this.s[this.i] !== '"') this.fail('unterminated string');
    this.i++;
    return JSON.parse(this.s.slice(start, this.i)) as string;
  }
  object(): JObj {
    this.i++;
    const entries: [string, JVal][] = [];
    this.ws();
    if (this.s[this.i] === '}') { this.i++; return { entries }; }
    for (;;) {
      this.ws();
      if (this.s[this.i] !== '"') this.fail('expected key');
      const k = this.string();
      this.ws();
      if (this.s[this.i] !== ':') this.fail('expected :');
      this.i++;
      entries.push([k, this.value()]);
      this.ws();
      if (this.s[this.i] === ',') { this.i++; continue; }
      if (this.s[this.i] === '}') { this.i++; return { entries }; }
      this.fail('expected , or }');
    }
  }
  array(): JVal[] {
    this.i++;
    const out: JVal[] = [];
    this.ws();
    if (this.s[this.i] === ']') { this.i++; return out; }
    for (;;) {
      out.push(this.value());
      this.ws();
      if (this.s[this.i] === ',') { this.i++; continue; }
      if (this.s[this.i] === ']') { this.i++; return out; }
      this.fail('expected , or ]');
    }
  }
}

export function parseManifest(text: string): Manifest {
  const p = new Parser(text);
  const root = p.value();
  p.ws();
  if (p.i !== text.length) p.fail('trailing content');
  if (!isObj(root)) throw new SyntaxError('package.json must be an object');
  const m = /\n([ \t]+)"/.exec(text);
  return { root, indent: m ? m[1]! : '  ', finalNewline: text.endsWith('\n') };
}

function ser(v: JVal, indent: string, depth: number): string {
  if (v === null || typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return JSON.stringify(v);
  const pad = indent.repeat(depth + 1);
  const end = indent.repeat(depth);
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    return '[\n' + v.map((x) => pad + ser(x, indent, depth + 1)).join(',\n') + '\n' + end + ']';
  }
  if ('raw' in v) return v.raw;
  if (v.entries.length === 0) return '{}';
  return '{\n' + v.entries.map(([k, x]) => pad + JSON.stringify(k) + ': ' + ser(x, indent, depth + 1)).join(',\n') + '\n' + end + '}';
}

export function serializeManifest(m: Manifest): string {
  return ser(m.root, m.indent, 0) + (m.finalNewline ? '\n' : '');
}

export function getField(m: Manifest, key: string): JVal | undefined {
  return m.root.entries.find(([k]) => k === key)?.[1];
}

export function getString(m: Manifest, key: string): string | null {
  const v = getField(m, key);
  return typeof v === 'string' ? v : null;
}

/** Entries of a dependency section, in file order. Non-string specs are skipped. */
export function depEntries(m: Manifest, section: DepSection): [string, string][] {
  const v = getField(m, section);
  if (!isObj(v)) return [];
  return v.entries.filter((e): e is [string, string] => typeof e[1] === 'string');
}

export function enginesNode(m: Manifest): string | null {
  const v = getField(m, 'engines');
  if (!isObj(v)) return null;
  const n = v.entries.find(([k]) => k === 'node')?.[1];
  return typeof n === 'string' ? n : null;
}

export function cloneManifest(m: Manifest): Manifest {
  const c = (v: JVal): JVal => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(c);
    if ('raw' in v) return { raw: v.raw };
    return { entries: v.entries.map(([k, x]) => [k, c(x)] as [string, JVal]) };
  };
  return { root: c(m.root) as JObj, indent: m.indent, finalNewline: m.finalNewline };
}

export function sectionObj(m: Manifest, section: string): JObj | null {
  const v = getField(m, section);
  return isObj(v) ? v : null;
}

export function setNodeEngine(m: Manifest, range: string): void {
  let eng = sectionObj(m, 'engines');
  if (!eng) { eng = { entries: [] }; m.root.entries.push(['engines', eng]); }
  const e = eng.entries.find(([k]) => k === 'node');
  if (e) e[1] = range; else eng.entries.push(['node', range]);
}
