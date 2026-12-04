import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verdict } from './secret-guard.mjs';

test('allows normal writes', () => {
  assert.equal(verdict(JSON.stringify({ path: 'packages/core/src/index.ts', content: 'export {}' })), null);
  assert.equal(verdict(JSON.stringify({ path: '.env.example', content: 'GITHUB_TOKEN=' })), null);
});
test('blocks secret paths', () => {
  assert.ok(verdict(JSON.stringify({ path: '.env', content: 'x' })));
  assert.ok(verdict(JSON.stringify({ path: 'a/.env.local', content: 'x' })));
  assert.ok(verdict(JSON.stringify({ path: 'deploy.env', content: 'x' })));
});
test('blocks secret content', () => {
  assert.ok(verdict('ghp_' + 'a'.repeat(36)));
  assert.ok(verdict('AKIA' + 'ABCDEFGHIJKLMNOP'));
  assert.ok(verdict('-----BEGIN RSA ' + 'PRIVATE KEY-----'));
});
test('its own source does not trigger it', () => {
  assert.equal(verdict(readFileSync(new URL('./secret-guard.mjs', import.meta.url), 'utf8')), null);
});
