# Implementation Plan: tombstone-badge

## Overview

Implement the tombstone-badge feature in three layers: a pure `renderBadge` function in `packages/core`, a `GET /api/badge` route in `apps/api`, and a "Copy badge" button in the `Certificate` React component. All tasks are ordered so that the pure core layer is built and tested before the API route is wired, and the API route is complete before the UI button is added.

## Tasks

- [x] 1. Implement `xmlEscape` and `BADGE_COLORS` in `packages/core/src/autopsy/badge.ts`
  - [x] 1.1. Create `packages/core/src/autopsy/badge.ts`; implement `xmlEscape(s: string): string` that replaces `&`, `<`, `>`, `"`, `'` with `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`
    _Requirements: 1.4_
  - [x] 1.2. Define and export `BADGE_COLORS: Record<DeathLabel, string>` mapping `Alive → #4c1`, `Pale → #97ca00`, `Undead → #dfb317`, `Zombie → #fe7d37`, `Dead as a doornail → #e05d44`; also export `FALLBACK_COLOR = '#9f9f9f'`
    _Requirements: 1.3, 3.1_

- [x] 2. Implement `renderBadge` and `fallbackBadge`
  - [x] 2.1. Implement `renderBadge(result: AutopsyResult): string` in `badge.ts`: two-panel Shields.io flat SVG with `xmlns`, `role="img"`, `<title>Necromancer: <label> <score></title>`, dark left panel ("necromancer"), coloured right panel using `BADGE_COLORS`, all dynamic text passed through `xmlEscape`, no external fonts, no I/O
    _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_
  - [x] 2.2. Implement `fallbackBadge(): string` that returns a badge with right-panel text "unknown" and colour `FALLBACK_COLOR`
    _Requirements: 3.1_
  - [x] 2.3. Add `export * from './autopsy/badge.js'` to `packages/core/src/index.ts`
    _Requirements: 1.1_

- [x] 3. Unit tests for `renderBadge` and `fallbackBadge`
  - [x] 3.1. Create `packages/core/src/autopsy/badge.test.ts`; test that the SVG output for each of the five `DeathLabel` values contains "necromancer" in the left panel and the correct `<label> <score>` text in the right panel
    _Requirements: 1.2, 5.1_
  - [x] 3.2. Test that the correct colour hex appears in the SVG for each of the five labels
    _Requirements: 1.3, 5.1_
  - [x] 3.3. Test that `role="img"` is present and that the `<title>` element contains `Necromancer: <label> <score>`
    _Requirements: 1.7, 5.1_
  - [x] 3.4. Test that `xmlEscape` converts each of `&`, `<`, `>`, `"`, `'` to its XML character reference
    _Requirements: 1.4, 5.1_
  - [x] 3.5. Test that `fallbackBadge` output contains "unknown" and `#9f9f9f`
    _Requirements: 3.1, 5.1_

- [x] 4. Property-based tests for `renderBadge`
  - [x] 4.1. Create `packages/core/src/autopsy/badge.pbt.test.ts`; import `params` from `testing/arbitraries.ts`; write the **Well-formed XML property**: for all `DeathLabel` × score `[0,100]` × arbitrary string combinations, `renderBadge` output starts with `<svg`, ends with `</svg>`, and contains no raw `&` outside XML character references
    _Requirements: 1.1, 1.4, 1.7, 5.2_
  - [x] 4.2. Write the **Determinism property**: for any `AutopsyResult` derived from `arbWorld` via `autopsy()`, two consecutive calls to `renderBadge` with the same argument return byte-identical strings
    _Requirements: 1.5, 5.2_

- [x] 5. Add `GET /api/badge` route to the Lambda handler
  - [x] 5.1. Add a `svgResult(body: string, cache?: string): FnUrlResult` helper in `apps/api/src/handler.ts` that sets `Content-Type: image/svg+xml` and the given `Cache-Control`
    _Requirements: 2.1_
  - [x] 5.2. Register `'/api/badge': 'GET'` in the `ROUTES` constant so non-GET methods receive a `405` response
    _Requirements: 2.4_
  - [x] 5.3. Add the `/api/badge` branch in `route()`: call `normalizeRepo`; return `svgResult(fallbackBadge())` on failure; call `buildWorld → autopsy → renderBadge` and return `svgResult(result, 'public, max-age=3600')` on success; wrap the entire fetch+autopsy block in a try/catch that returns `svgResult(fallbackBadge())`; call the existing `log` helper
    _Requirements: 2.1, 2.2, 2.3, 2.5, 3.2_

- [x] 6. Unit tests for the badge route
  - [x] 6.1. Add tests to `apps/api/src/handler.test.ts`: valid `repo` → HTTP 200, `Content-Type: image/svg+xml`, `Cache-Control: public, max-age=3600`
    _Requirements: 2.1, 5.3_
  - [x] 6.2. Test that missing or invalid `repo` → HTTP 200 with fallback badge body containing "unknown"
    _Requirements: 2.2, 3.2, 5.3_
  - [x] 6.3. Test that a `SourceError` from `buildWorld` → HTTP 200 with fallback badge body
    _Requirements: 2.3, 3.2, 5.3_
  - [x] 6.4. Test that `POST /api/badge` → `405 Method Not Allowed`
    _Requirements: 2.4, 5.3_

- [x] 7. Add "Copy badge" button to the `Certificate` component
  - [x] 7.1. Add a `CopyBadgeButton` component (inline in `Certificate.tsx`) accepting `repo: string` that builds `[![Necromancer](${window.location.origin}/api/badge?repo=${repo})](${window.location.origin}/autopsy/${repo})` and calls `navigator.clipboard.writeText` on click
    _Requirements: 4.1, 4.2_
  - [x] 7.2. Manage `copied` boolean state: set to `true` on successful clipboard write and schedule a 2-second `setTimeout` to reset to `false`; catch clipboard errors silently without updating state
    _Requirements: 4.3, 4.4_
  - [x] 7.3. Render `{isRepo && <CopyBadgeButton repo={r.repo} />}` inside the bottom action row of `Certificate` so the button is absent for sandbox results
    _Requirements: 4.1, 4.5_

- [ ]* 8. Manual smoke test
  - [~] 8.1. Verify that `GET /api/badge?repo=moment/moment` returns a valid SVG in a browser and renders correctly in a GitHub README preview
    _Requirements: 2.1_

## Notes

- Tasks 1–4 (pure core) must be complete and `npm test` must pass before starting Task 5.
- Tasks 5–6 (API route) must be complete before starting Task 7.
- Task 8 is optional and is intended for a manual post-deploy check.
- `renderBadge` must remain in `packages/core` and must have no I/O. The `window.location.origin` reference lives only in the React component (Task 7).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5"] },
    { "id": 3, "tasks": ["4.1", "4.2"] },
    { "id": 4, "tasks": ["5.1", "5.2", "5.3"] },
    { "id": 5, "tasks": ["6.1", "6.2", "6.3", "6.4"] },
    { "id": 6, "tasks": ["7.1", "7.2", "7.3"] },
    { "id": 7, "tasks": ["8.1"] }
  ]
}
```
