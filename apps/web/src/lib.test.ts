import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { buildKit } from '@necro/core';
import type { AutopsyResult } from '@necro/core';
import { readFileSync } from 'node:fs';
import { kitZip, normalizeRepo } from './lib';

const r = JSON.parse(readFileSync(new URL('../public/featured/request__request.json', import.meta.url), 'utf8')) as AutopsyResult;

describe('web lib', () => {
  it('normalizes repo input like the API does', () => {
    expect(normalizeRepo('request/request')).toBe('request/request');
    expect(normalizeRepo(' https://github.com/sass/node-sass.git ')).toBe('sass/node-sass');
    expect(normalizeRepo('github.com/angular/angular.js/')).toBe('angular/angular.js');
    expect(normalizeRepo('nope')).toBeNull();
    expect(normalizeRepo('a/..')).toBeNull();
  });
  it('kit zip is byte-identical across runs and holds every kit file', () => {
    const a = kitZip(r, 'https://example.test');
    const b = kitZip(r, 'https://example.test');
    expect(a.name).toBe('necromancer-kit-request-request.zip');
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    const files = unzipSync(a.bytes);
    const kit = buildKit(r, 'https://example.test');
    expect(Object.keys(files).sort()).toEqual(Object.keys(kit).sort());
    for (const k of Object.keys(kit)) expect(strFromU8(files[k]!)).toBe(kit[k]);
  });
});
