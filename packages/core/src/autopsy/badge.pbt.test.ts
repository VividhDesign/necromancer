import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { AutopsyResult, DeathLabel } from '../model/index.js';
import { arbWorld, params } from '../testing/arbitraries.js';
import { NOW } from '../testing/fixtures.js';
import { renderBadge } from './badge.js';
import { autopsy } from './index.js';

/** Minimal AutopsyResult — only certificate.label and certificate.score feed renderBadge. */
function makeResult(label: DeathLabel, score: number): AutopsyResult {
  return {
    schemaVersion: 1,
    repo: 'test/repo',
    generatedAt: '2026-01-01T00:00:00.000Z',
    deps: [],
    findings: [],
    warnings: [],
    plan: { runtime: '26', steps: [], quarantine: [], goal: {}, verify: 'npm install' },
    certificate: {
      repo: 'test/repo',
      score,
      label,
      projectedScore: score,
      projectedLabel: label,
      factors: { stale: 0, archived: 0, deprecated: 0, vulns: 0, majors: 0, runtime: 0, tooling: 0 },
      born: null,
      lastBreath: null,
      causeOfDeath: 'none',
      contributing: [],
      obituary: 'A test repo.',
    },
  };
}

const arbDeathLabel = fc.constantFrom<DeathLabel>(
  'Alive',
  'Pale',
  'Undead',
  'Zombie',
  'Dead as a doornail',
);

describe('PBT badge', () => {
  it('P-badge-1 well-formed XML: output is valid SVG for any label, score, and text', () => {
    fc.assert(
      fc.property(
        arbDeathLabel,
        fc.integer({ min: 0, max: 100 }),
        (label, score) => {
          const svg = renderBadge(makeResult(label, score));

          // Must start with <svg and end with </svg>
          expect(svg).toMatch(/^<svg/);
          expect(svg).toMatch(/<\/svg>$/);

          // No bare & outside XML character references
          const stripped = svg.replace(/&(?:amp|lt|gt|quot|#39|#\d+);/g, '');
          expect(stripped).not.toContain('&');
        },
      ),
      params,
    );
  });

  it('P-badge-2 determinism: same AutopsyResult always produces same SVG bytes', () => {
    fc.assert(
      fc.property(arbWorld, (w) => {
        const result = autopsy(w, NOW);
        expect(renderBadge(result)).toBe(renderBadge(result));
      }),
      params,
    );
  });
});
