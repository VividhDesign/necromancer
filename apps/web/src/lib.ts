import { zipSync, strToU8 } from 'fflate';
import { buildKit, slugOf } from '@necro/core';
import type { AutopsyResult, DeathLabel } from '@necro/core';

const REPO_RE = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
export function normalizeRepo(input: string): string | null {
  let s = input.trim();
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)/i);
  if (m) s = `${m[1]}/${m[2]}`;
  s = s.replace(/\.git$/, '').replace(/\/+$/, '');
  return REPO_RE.test(s) && !s.includes('..') ? s : null;
}

export const LABEL_TEXT: Record<DeathLabel, string> = {
  Alive: 'text-amber', Pale: 'text-bone', Undead: 'text-ash', Zombie: 'text-crimson-text', 'Dead as a doornail': 'text-crimson-text',
};
export const LABEL_STROKE: Record<DeathLabel, string> = {
  Alive: '#E0A33A', Pale: '#E8E2D0', Undead: '#9C968A', Zombie: '#E5484D', 'Dead as a doornail': '#E5484D',
};

export const KIT_MTIME = new Date('2026-10-31T00:00:00Z');
export function kitZip(r: AutopsyResult, siteUrl: string): { name: string; bytes: Uint8Array; files: number } {
  const kit = buildKit(r, siteUrl);
  const entries: Record<string, Uint8Array> = {};
  for (const k of Object.keys(kit).sort()) entries[k] = strToU8(kit[k]!);
  return { name: `necromancer-kit-${slugOf(r.repo)}.zip`, bytes: zipSync(entries, { mtime: KIT_MTIME, level: 6 }), files: Object.keys(entries).length };
}

export function download(name: string, bytes: Uint8Array, type = 'application/zip'): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const fmtDate = (iso: string) => iso.slice(0, 10);
