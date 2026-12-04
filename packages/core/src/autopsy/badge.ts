import type { AutopsyResult, DeathLabel } from '../model/index.js';

export const BADGE_COLORS: Record<DeathLabel, string> = {
  'Alive': '#4c1',
  'Pale': '#97ca00',
  'Undead': '#dfb317',
  'Zombie': '#fe7d37',
  'Dead as a doornail': '#e05d44',
};

export const FALLBACK_COLOR = '#9f9f9f';

/** XML-escapes a string for safe insertion into SVG text or attribute values.
 *  Replacements are applied in order: & first to avoid double-escaping. */
export function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds a two-panel Shields.io flat-style SVG badge.
 * Pure: no I/O, no Date.now(), no Math.random().
 */
function buildBadgeSvg(leftText: string, rightText: string, rightColor: string): string {
  const leftW = 110;
  const rightW = Math.max(1, rightText.length) * 7 + 20;
  const totalW = leftW + rightW;
  const h = 20;

  // Text x positions (in scaled units, i.e. ×10)
  // Centre of left panel: leftW/2 → ×10 = leftW*5; centre of right panel similarly
  const leftTextX = leftW * 5;
  const rightTextX = (leftW + rightW / 2) * 10;

  const titleText = `Necromancer: ${xmlEscape(rightText)}`;
  const ariaLabel = titleText;

  const leftEscaped = xmlEscape(leftText);
  const rightEscaped = xmlEscape(rightText);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${h}" role="img" aria-label="${ariaLabel}">` +
    `<title>${titleText}</title>` +
    `<defs>` +
    `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0.1"/>` +
    `<stop offset="1" stop-color="#fff" stop-opacity="0.05"/>` +
    `</linearGradient>` +
    `</defs>` +
    `<rect width="${leftW}" height="${h}" fill="#555"/>` +
    `<rect x="${leftW}" width="${rightW}" height="${h}" fill="${rightColor}"/>` +
    `<rect width="${totalW}" height="${h}" fill="url(#s)"/>` +
    `<g fill="#fff" text-anchor="middle" font-family="DejaVu Sans,Verdana,Geneva,sans-serif" font-size="110">` +
    `<g transform="scale(.1)" fill="#010101" fill-opacity=".3">` +
    `<text x="${leftTextX}" y="150" dy="1">${leftEscaped}</text>` +
    `<text x="${rightTextX}" y="150" dy="1">${rightEscaped}</text>` +
    `</g>` +
    `<g transform="scale(.1)">` +
    `<text x="${leftTextX}" y="150">${leftEscaped}</text>` +
    `<text x="${rightTextX}" y="150">${rightEscaped}</text>` +
    `</g>` +
    `</g>` +
    `</svg>`;
}

/**
 * Returns a Shields.io flat-style SVG string for the given autopsy result.
 * Pure function: no I/O, no Date.now(), no Math.random().
 * The same input always produces the same bytes.
 */
export function renderBadge(result: AutopsyResult): string {
  const { label, score } = result.certificate;
  const rightText = `${label} ${score}`;
  const color = BADGE_COLORS[label];
  return buildBadgeSvg('necromancer', rightText, color);
}

/**
 * Returns the grey fallback badge (label "unknown").
 * Used by the API route on any error.
 */
export function fallbackBadge(): string {
  return buildBadgeSvg('necromancer', 'unknown', FALLBACK_COLOR);
}
