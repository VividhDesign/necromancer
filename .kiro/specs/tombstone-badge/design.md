# Design Document — tombstone-badge

## Overview

This feature adds three cohesive pieces:

1. **`renderBadge`** — a pure function in `packages/core` that converts an `AutopsyResult` into a Shields.io-style SVG string.
2. **`GET /api/badge`** — a new Lambda route in `apps/api` that calls `renderBadge` and returns the SVG, with a no-break fallback for every error path.
3. **Copy-badge button** — a small addition to the `Certificate` React component that copies the badge Markdown to the clipboard.

All three pieces are additive and do not alter any existing behaviour.

## Key Decisions

| Decision | Rationale |
|---|---|
| Pure SVG generation (no external library) | No new dependencies are allowed by the security rules. The badge structure is simple enough to build from a template string. |
| Fallback badge returns HTTP 200 | README image tags must never show a broken image, so all error branches return a valid SVG with status 200. |
| Fallback produced by `renderBadge` itself | Keeping one code path for SVG construction avoids duplication and means the fallback is always structurally valid. |
| Colour palette from Shields.io flat style | Familiar to developers; directly maps to the existing DeathLabel colour semantics used in the UI. |
| `renderBadge` exported from `packages/core` | Keeps badge logic in the pure core layer, testable without any I/O setup. |
| `xmlEscape` as a private helper | XML-escaping is a pure, single-responsibility function well-suited to a property-based test. |

## Architecture

```mermaid
flowchart LR
    subgraph packages/core
        RE[renderBadge]
        XE[xmlEscape]
        RE --> XE
    end
    subgraph apps/api
        H[handler.ts\nGET /api/badge]
        H -->|autopsy result| RE
        H -->|error| FB[fallback renderBadge]
    end
    subgraph apps/web
        C[Certificate.tsx\nCopy badge button]
        C -->|window.location.origin| CB[clipboard]
    end
    H -->|image/svg+xml| README[README img tag]
    C -->|Markdown| README
```

## Components and Interfaces

### `packages/core/src/autopsy/badge.ts` (new file)

```typescript
import type { AutopsyResult, DeathLabel } from '../model/index.js';

/** XML-escapes a string for safe insertion into SVG text or attribute values. */
export function xmlEscape(s: string): string;

/** Badge colour hex for each DeathLabel. */
export const BADGE_COLORS: Record<DeathLabel, string>;

/**
 * Returns a Shields.io flat-style SVG string for the given autopsy result.
 * Pure function: no I/O, no Date.now(), no Math.random().
 * The same input always produces the same bytes.
 */
export function renderBadge(result: AutopsyResult): string;

/**
 * Returns the grey fallback badge (label "unknown").
 * Used by the API route on any error.
 */
export function fallbackBadge(): string;
```

`renderBadge` builds the SVG with inline string interpolation. All dynamic values are passed through `xmlEscape`. The SVG uses a `<linearGradient>` for the top-to-bottom shine, two `<rect>` elements, two `<text>` elements (one shadow, one foreground per panel), a `<title>`, and `role="img"`. No external fonts — the font stack is `DejaVu Sans,Verdana,Geneva,sans-serif`, which is standard for Shields.io badges and embeds no font data.

**Colour table:**

| DeathLabel | Hex |
|---|---|
| `Alive` | `#4c1` |
| `Pale` | `#97ca00` |
| `Undead` | `#dfb317` |
| `Zombie` | `#fe7d37` |
| `Dead as a doornail` | `#e05d44` |
| *(fallback)* | `#9f9f9f` |

**SVG layout constants** (approximate Shields.io flat values):

| Constant | Value |
|---|---|
| Height | `20` px |
| Left panel width | `110` px (holds "necromancer" at ~6.9 px/char) |
| Right panel width | computed from label text length × ~6.9 + 10 px padding each side |
| Font size | `110` (SVG units = 11 px with `font-size-adjust`) |
| Text y | `150` (SVG units, `transform="scale(0.1)"` applied to the whole SVG) |

The function returns a complete `<svg>` element starting with `<?xml ...?>` is intentionally omitted so the SVG can be inlined in HTML. The root element carries `xmlns="http://www.w3.org/2000/svg"`.

### `packages/core/src/index.ts` — exports

`renderBadge` and `fallbackBadge` are added to the existing wildcard re-export via `export * from './autopsy/badge.js'`.

### `apps/api/src/handler.ts` — badge route

```typescript
// Added to ROUTES:
'/api/badge': 'GET'

// New branch inside route():
if (path === '/api/badge') {
  const raw = queryParam(event, 'repo') ?? '';
  const r = normalizeRepo(raw);
  if (!r) return svgResult(fallbackBadge());
  repo = r;
  try {
    const now = new Date();
    const world = await buildWorld(r, { token: process.env.GITHUB_TOKEN, now }, stats);
    const result = autopsy(world, now);
    return svgResult(renderBadge(result), 'public, max-age=3600');
  } catch {
    return svgResult(fallbackBadge());
  }
}
```

A new local helper `svgResult` is added alongside the existing `json` helper:

```typescript
const svgResult = (body: string, cache = 'no-store'): FnUrlResult => ({
  statusCode: 200,
  headers: {
    'Content-Type': 'image/svg+xml',
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
  },
  body,
});
```

The error catch wraps the entire `buildWorld` + `autopsy` call. Any `SourceError` or unhandled exception inside the badge branch falls through to `svgResult(fallbackBadge())` before the outer `try/catch` in `handler` logs it. The outer catch is not reached for the badge route because the inner catch always returns a result.

### `apps/web/src/components/Certificate.tsx` — copy button

The copy button is added inside the existing bottom action row of the `Certificate` component, rendered only when `r.repo !== 'sandbox'`:

```tsx
{isRepo && <CopyBadgeButton repo={r.repo} />}
```

`CopyBadgeButton` is a small inline component (defined in the same file) that:

1. Builds the Markdown string using `window.location.origin`.
2. Calls `navigator.clipboard.writeText(...)` on click.
3. Manages a boolean `copied` state that flips to `true` on success (triggering a 2-second timeout that resets it) and is ignored on failure (no crash, no state change).

## Data Models

No new persistent data models. The function signature `renderBadge(result: AutopsyResult): string` is entirely derived from the existing `AutopsyResult` and `DeathLabel` types in `packages/core/src/model/index.ts`.

## Error Handling

| Condition | Behaviour |
|---|---|
| `normalizeRepo` returns `null` | Return fallback badge, HTTP 200 |
| `SourceError` from `buildWorld` | Return fallback badge, HTTP 200 (outer logger still fires) |
| Any other thrown error | Return fallback badge, HTTP 200 (outer logger still fires) |
| `navigator.clipboard` write fails | Swallow the error; button stays at "Copy badge" |
| `renderBadge` called with arbitrary label | The colour lookup uses a `Record<DeathLabel, string>`; TypeScript exhaustiveness ensures no label is unhandled |

## Testing Strategy

### Unit tests — `packages/core/src/autopsy/badge.test.ts`

| Test | What it checks |
|---|---|
| Left panel contains "necromancer" | The literal string appears in the SVG output |
| Right panel text for each label | `Alive 10`, `Pale 30`, `Undead 50`, `Zombie 70`, `Dead as a doornail 90` appear verbatim |
| Colour per label | Each of the five hex values appears in the SVG for the matching label |
| `role="img"` present | Attribute is in the output |
| `<title>` text | `Necromancer: Zombie 74` appears in the title element |
| `xmlEscape` special chars | `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;` all escape correctly |
| Fallback badge content | Contains "unknown" and `#9f9f9f` |

### Unit tests — `apps/api/src/handler.test.ts`

| Test | What it checks |
|---|---|
| Valid repo → 200 SVG | `Content-Type: image/svg+xml`, `Cache-Control: public, max-age=3600` |
| Invalid repo → fallback SVG (200) | Contains "unknown" |
| SourceError → fallback SVG (200) | Still HTTP 200 |
| POST to `/api/badge` → 405 | Method not allowed |

### React component — visual / example

The `CopyBadgeButton` logic is straightforward clipboard interaction. It is covered by a unit test that mocks `navigator.clipboard.writeText` and verifies the state transitions (default label → "Copied!" → "Copy badge" after timeout).

### Property-based tests — `packages/core/src/autopsy/badge.pbt.test.ts`

Two properties, using fast-check with the standard `params` from `testing/arbitraries.ts`.

## Correctness Properties

### Property 1: Well-formed XML for any label, score, and text

**Universal statement:** For all values of `DeathLabel`, all integers in `[0, 100]`, and all strings (including strings containing `&`, `<`, `>`, `"`, `'`), `renderBadge` returns a string that:
- starts with `<svg` and ends with `</svg>`,
- contains no raw `&` character outside of an XML character reference (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&#...;`),
- contains no raw `<` or `>` characters inside attribute values or text content.

Fast-check implementation sketch:
```typescript
fc.assert(fc.property(
  fc.constantFrom<DeathLabel>('Alive','Pale','Undead','Zombie','Dead as a doornail'),
  fc.integer({ min: 0, max: 100 }),
  fc.string(),          // arbitrary label text — exercises xmlEscape
  (label, score, _extra) => {
    const result = makeMinimalResult(label, score);
    const svg = renderBadge(result);
    expect(svg).toMatch(/^<svg/);
    expect(svg).toMatch(/<\/svg>$/);
    // No bare & outside character references
    expect(svg.replace(/&(?:amp|lt|gt|quot|#39|#\d+);/g, '')).not.toContain('&');
  },
), params);
```

**Validates: Requirements 1.1, 1.4, 1.7**

### Property 2: Determinism

**Universal statement:** For any `AutopsyResult`, calling `renderBadge` twice with the same argument returns byte-identical strings.

Fast-check implementation sketch:
```typescript
fc.assert(fc.property(
  arbAutopsyResult,   // derived from arbWorld via autopsy()
  (result) => {
    expect(renderBadge(result)).toBe(renderBadge(result));
  },
), params);
```

**Validates: Requirements 1.5**
