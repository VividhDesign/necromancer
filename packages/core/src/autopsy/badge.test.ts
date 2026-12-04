import { describe, it, expect } from 'vitest';
import { renderBadge, fallbackBadge, xmlEscape, BADGE_COLORS } from '../autopsy/badge.js';
import type { AutopsyResult, DeathLabel } from '../model/index.js';

// ---------------------------------------------------------------------------
// Minimal fixture helper
// Only certificate.label and certificate.score matter for renderBadge.
// ---------------------------------------------------------------------------
function makeResult(label: DeathLabel, score: number): AutopsyResult {
  return {
    schemaVersion: 1,
    repo: 'test/repo',
    generatedAt: '2026-01-01T00:00:00.000Z',
    deps: [],
    findings: [],
    warnings: [],
    plan: {
      runtime: '26',
      steps: [],
      quarantine: [],
      goal: {},
      verify: 'npm install',
    },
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

// ---------------------------------------------------------------------------
// 3.1 – Left panel "necromancer" text and right panel "<label> <score>" text
// ---------------------------------------------------------------------------
describe('renderBadge: left and right panel text', () => {
  const cases: [DeathLabel, number][] = [
    ['Alive', 5],
    ['Pale', 25],
    ['Undead', 50],
    ['Zombie', 74],
    ['Dead as a doornail', 90],
  ];

  for (const [label, score] of cases) {
    it(`contains "necromancer" and "${label} ${score}" for label=${label}`, () => {
      const svg = renderBadge(makeResult(label, score));
      expect(svg).toContain('necromancer');
      expect(svg).toContain(`${label} ${score}`);
    });
  }
});

// ---------------------------------------------------------------------------
// 3.2 – Correct colour hex for each death label
// ---------------------------------------------------------------------------
describe('renderBadge: right-panel colour', () => {
  it('Alive uses #4c1', () => {
    expect(renderBadge(makeResult('Alive', 0))).toContain(BADGE_COLORS['Alive']);
    expect(renderBadge(makeResult('Alive', 0))).toContain('#4c1');
  });

  it('Pale uses #97ca00', () => {
    expect(renderBadge(makeResult('Pale', 20))).toContain('#97ca00');
  });

  it('Undead uses #dfb317', () => {
    expect(renderBadge(makeResult('Undead', 45))).toContain('#dfb317');
  });

  it('Zombie uses #fe7d37', () => {
    expect(renderBadge(makeResult('Zombie', 70))).toContain('#fe7d37');
  });

  it('Dead as a doornail uses #e05d44', () => {
    expect(renderBadge(makeResult('Dead as a doornail', 95))).toContain('#e05d44');
  });
});

// ---------------------------------------------------------------------------
// 3.3 – role="img" and <title> element
// ---------------------------------------------------------------------------
describe('renderBadge: accessibility attributes', () => {
  it('has role="img"', () => {
    const svg = renderBadge(makeResult('Zombie', 74));
    expect(svg).toContain('role="img"');
  });

  const cases: [DeathLabel, number][] = [
    ['Alive', 5],
    ['Pale', 25],
    ['Undead', 50],
    ['Zombie', 74],
    ['Dead as a doornail', 90],
  ];

  for (const [label, score] of cases) {
    it(`<title> reads "Necromancer: ${label} ${score}"`, () => {
      const svg = renderBadge(makeResult(label, score));
      expect(svg).toContain(`<title>Necromancer: ${label} ${score}</title>`);
    });
  }
});

// ---------------------------------------------------------------------------
// 3.4 – xmlEscape converts each special character
// ---------------------------------------------------------------------------
describe('xmlEscape', () => {
  it('escapes &', () => expect(xmlEscape('a & b')).toBe('a &amp; b'));
  it('escapes <', () => expect(xmlEscape('a < b')).toBe('a &lt; b'));
  it('escapes >', () => expect(xmlEscape('a > b')).toBe('a &gt; b'));
  it('escapes "', () => expect(xmlEscape('say "hi"')).toBe('say &quot;hi&quot;'));
  it("escapes '", () => expect(xmlEscape("it's")).toBe('it&#39;s'));

  it('escapes all five in one string', () => {
    expect(xmlEscape(`& < > " '`)).toBe('&amp; &lt; &gt; &quot; &#39;');
  });

  it('does not double-escape (& first)', () => {
    // If & were replaced last, the already-escaped &lt; would become &amp;lt;
    expect(xmlEscape('<&>')).toBe('&lt;&amp;&gt;');
  });
});

// ---------------------------------------------------------------------------
// 3.5 – fallbackBadge contains "unknown" and grey hex #9f9f9f
// ---------------------------------------------------------------------------
describe('fallbackBadge', () => {
  it('contains the text "unknown"', () => {
    expect(fallbackBadge()).toContain('unknown');
  });

  it('uses grey colour #9f9f9f', () => {
    expect(fallbackBadge()).toContain('#9f9f9f');
  });

  it('still contains "necromancer" in the left panel', () => {
    expect(fallbackBadge()).toContain('necromancer');
  });
});
