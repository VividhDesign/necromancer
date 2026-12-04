---
inclusion: fileMatch
fileMatchPattern: "apps/web/**/*.{tsx,css}"
---
# UI design rules (apps/web)

## Design tokens

```css
@import "tailwindcss";
@theme {
  --color-obsidian: #0B0B0D;     /* page background */
  --color-charcoal: #16161A;     /* cards */
  --color-charcoal-2: #1F1F24;   /* raised cards, inputs */
  --color-bone: #E8E2D0;         /* main text */
  --color-ash: #9C968A;          /* secondary text */
  --color-amber: #E0A33A;        /* candle light: primary actions, focus, "alive" */
  --color-crimson: #B3242E;      /* FILLS ONLY: seal, critical badge background */
  --color-crimson-text: #E5484D; /* red text, only on obsidian or charcoal */
  --font-display: "Cormorant Garamond", Georgia, serif;
  --font-sans: "Inter", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}
```

**Contrast** (WCAG ratio; AA text needs 4.5):

| Pair | Ratio | Verdict |
|---|---|---|
| bone on obsidian | 15.2 | OK |
| ash on obsidian | 6.7 | OK |
| amber on obsidian | 8.9 | OK |
| crimson-text on obsidian | 5.0 | OK |
| crimson-text on charcoal | 4.6 | OK |
| crimson-text on charcoal-2 | 4.2 | **never** |
| crimson on obsidian | 3.0 | fills/borders only, **never text** |
| bone on a crimson fill | 5.0 | OK (critical badge, seal text) |
| obsidian on an amber fill | 8.9 | OK (primary button) |

**Label colours:**
- Alive → amber;
- Pale → bone;
- Undead → ash;
- Zombie → crimson-text;
- Dead as a doornail → crimson-text, plus the crimson seal.

**Rules:**
- No purple, no cyan, no neon gradients.
- Fonts are self-hosted with @fontsource: Cormorant Garamond 500/600/700 for headings and the certificate only; Inter 400/500/600 for body text (at least 16px); JetBrains Mono 400 for versions and code. Import them in `main.tsx`.

### Effects (CSS and inline SVG only; no image assets except og.png)

- **Fog:** two layered radial gradients drifting slowly (60 s loop). Opacity at most 0.15, `pointer-events: none`, `aria-hidden="true"`.
- **Candle flicker:** a subtle irregular amber glow (keyframes, about 3 s) on the H1 and the seal.
- **Score dial:** an SVG ring that animates 0 → score in 1.2 s.
- **Wax seal:** a crimson SVG disc with bone text on a circular path, rotated −8°.
- **Tombstones:** CSS shapes with rounded tops in charcoal, with bone "engraved" text.
- **"IT'S ALIVE":** letters flicker in once with an amber glow.
- **`prefers-reduced-motion: reduce`:** no fog drift and no flicker; the dial shows its final value at once; "IT'S ALIVE" appears without animation.

### Accessibility

- Meet WCAG 2.2 AA. Use only the contrast pairs above.
- Every interactive element has a 2px amber `focus-visible` outline with a 2px offset.
- Add a skip link, landmarks (header, nav, main, footer) and one `h1` per page.
- The loader and status messages use `aria-live="polite"`; errors use `role="alert"`.
- The dial is `role="img"` with `aria-label="Death Score 72 of 100, Zombie"`.
- Tabs use proper `tablist`/`tab` roles with arrow keys.
- Every input has a visible label. Targets are at least 24×24 px. Meaning is never shown by colour alone.

### Copy tone

- Spooky first, plain second. Every themed term shows its plain meaning (subtitle or tooltip) where it first appears:

| Term | Plain meaning |
|---|---|
| Exhume | Analyse a repo |
| Death Certificate | Health report |
| Death Score | 0 = healthy, 100 = dead |
| Cause of death | Main problem |
| Prepare the body | Runtime, CI and lockfile |
| Exorcise | Remove or replace dead packages |
| Heal | Fix known vulnerabilities |
| Raise the bones | Upgrade major versions |
| Breathe | Build and test |
| Quarantine | Can't be fixed automatically |
| Graveyard | Your past analyses |
| Resurrection kit | Kiro spec, steering and hook (zip) |

- Respect maintainers. Never mock a project. Obituaries are affectionate, and deprecations are described as deliberate decisions by the maintainers.

**Error copy, exact:**

| Code (status) | Message |
|---|---|
| INVALID_INPUT (400) | "That's not a repo name. Try owner/repo." |
| NOT_FOUND (404) | "No grave found at that address." |
| NO_MANIFEST (422) | "No package.json at the root — Necromancer reads JavaScript repos." |
| TOO_LARGE (422) | "Too big to examine here (over 150 direct dependencies or a very large package.json). Try the sandbox with a smaller one." |
| RATE_LIMITED (429) | "The spirits are tired (GitHub rate limit). Try a featured repo or the sandbox." |
| UPSTREAM (503) / TIMEOUT (504) | "The underworld is slow. Try again." |
| network failure | "Lost contact with the underworld. Check your connection and try again." |
| INTERNAL (500) | "Something broke on our side. Try again." |
