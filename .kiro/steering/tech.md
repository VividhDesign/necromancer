---
inclusion: always
---
# Tech

## Stack

| Layer | Technology |
|---|---|
| Language | TypeScript (strict), ESM throughout (`"type": "module"`) |
| Node requirement | `>=22` (target LTS in production: Node 26, arm64) |
| Monorepo | npm workspaces: `packages/*`, `apps/*` |
| Bundler | esbuild (API bundle via `scripts/bundle.mjs`); Vite 8 (web) |
| Test runner | Vitest 5 |
| Property-based tests | fast-check 4 |
| Type checker | TypeScript 7 (`npm run typecheck`) |
| Frontend | React 19, react-router 8, Tailwind CSS v4 |
| Infrastructure | AWS SAM; Lambda Function URL (Node 26 arm64); CloudFront + S3 (full stack) or single Lambda in LITE mode |

## Package layout

```
packages/
  core/       Pure TypeScript; no I/O, no Date.now(), no Math.random().
              `now` is injected. Contains: manifest parser, OSV evaluator,
              death score, planner, spec generator, kit builder.
  sources/    GitHub, npm and OSV HTTP clients. 8 s timeout, one retry,
              concurrency 8, 25 s overall deadline. Typed SourceError codes.
              Host allow-list enforced here.
apps/
  api/        One AWS Lambda (Node 26, arm64). Routes: GET /api/health,
              GET /api/autopsy?repo=, POST /api/autopsy-manifest.
              Serves the SPA when SERVE_STATIC=1 (LITE mode).
  web/        Vite + React 19 + Tailwind v4 + react-router 8.
              Kit zip built in-browser with fflate; byte-identical across runs.
              Pages: Home, Autopsy, Sandbox, About, NotFound.
              Fonts self-hosted via @fontsource.
```

## Key data flow

```
GitHub ─┐
npm ────┼─► packages/sources ─► World (plain JSON)
OSV ────┤                         │
Node EOL┘                         ▼
                         packages/core (pure)
                           autopsy · score · plan · specgen
                                    │
                                    ▼
                           AutopsyResult ─► kit (.kiro spec zip)
```

The `World` type is the boundary between I/O and pure logic. `AutopsyResult` is the full serialisable output consumed by the UI and the kit builder.

## Build and dev commands

```bash
npm ci
npm run typecheck          # tsc across all packages
npm test                   # unit tests (excludes *.pbt.test.ts)
npm run test:pbt           # property-based tests (numRuns=200 by default)
PBT_RUNS=1000 npm run test:pbt  # long run

npm run dev:api            # API on http://localhost:8787
npm run dev:web            # web on http://localhost:5173, proxies /api

npm run build              # Vite build of apps/web
npm run bundle:api         # esbuild bundle of apps/api
npm run precompute         # regenerate featured/ snapshots (calls GitHub/npm/OSV live)

LITE=1 ./scripts/deploy.sh  # deploy via AWS SAM
./scripts/smoke.sh          # post-deploy smoke check
```

## Core purity rules

- `packages/core` has **no I/O**: no `Date.now()`, no `Math.random()`, no network, no `fs`. `now` is always a parameter.
- Every output collection is sorted deterministically (name, then semver).
- The same input must produce byte-identical output on every run (determinism is a tested property).

## API contracts

- `GET /api/health` → `{ ok: true, version, time }`
- `GET /api/autopsy?repo=owner/repo` → `AutopsyResult` (JSON); cached `max-age=300, s-maxage=3600`
- `POST /api/autopsy-manifest` body `{ packageJson: string }` → `AutopsyResult`; max 100 KB; not cached
- All errors → `{ error: { code, message } }` with the status codes in `handler.ts`

## Dependencies policy

- No new dependencies without asking the human (security rule).
- The Book of the Dead (`packages/core/src/data/book.json`) is the canonical list of deprecated packages and replacements. Never update it without verifying the registry notice.
- Fonts are self-hosted via `@fontsource`; no CDN font requests.
