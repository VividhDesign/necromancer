---
inclusion: always
---
# Structure

## Repository layout

```
necromancer/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── handler.ts        Lambda entry point; routes, error handling, logging
│   │   │   ├── local.ts          Local dev server (wraps handler)
│   │   │   └── static.ts         SPA static-file serving (LITE mode)
│   │   ├── dist/                 esbuild output (committed for fast deploy)
│   │   └── package.json
│   └── web/
│       ├── src/
│       │   ├── main.tsx          App entry; font imports
│       │   ├── index.css         Tailwind v4 theme tokens
│       │   ├── api.ts            Typed fetch wrappers for /api/*
│       │   ├── lib.ts            Shared UI utilities
│       │   ├── pages/
│       │   │   ├── Home.tsx
│       │   │   ├── Autopsy.tsx   Result page for owner/repo
│       │   │   ├── Sandbox.tsx   Paste-a-package.json flow
│       │   │   ├── About.tsx
│       │   │   └── NotFound.tsx
│       │   └── components/
│       │       ├── Certificate.tsx  Death certificate card + wax seal
│       │       ├── Dial.tsx         Animated SVG score ring
│       │       ├── Findings.tsx     Findings list with evidence links
│       │       ├── PlanView.tsx     Five-phase resurrection plan
│       │       ├── SpecTabs.tsx     Kit preview tabs
│       │       ├── Layout.tsx       Page shell: header, nav, footer, fog
│       │       ├── Loader.tsx       aria-live spinner
│       │       ├── Seal.tsx         Wax seal SVG
│       │       └── Toast.tsx        Error / info toasts
│       ├── public/
│       │   └── featured/           Precomputed AutopsyResult JSON files
│       ├── index.html
│       └── package.json
│
├── packages/
│   ├── core/
│   │   └── src/
│   │       ├── model/index.ts      All shared types (World, AutopsyResult, Plan, …)
│   │       ├── autopsy/
│   │       │   ├── index.ts        autopsy() entry; composes the result
│   │       │   ├── analyze.ts      Dep resolution, finding generation
│   │       │   ├── score.ts        Death score and label
│   │       │   ├── certificate.ts  Certificate builder
│   │       │   ├── manifest.ts     package.json round-trip parser
│   │       │   ├── osv.ts          OSV range evaluator
│   │       │   ├── versions.ts     semver helpers
│   │       │   ├── runtime.ts      Node EOL evaluation
│   │       │   ├── book.ts         Book of the Dead lookup
│   │       │   ├── autopsy.test.ts Unit tests
│   │       │   └── core.pbt.test.ts  Property-based tests (fast-check)
│   │       ├── planner/index.ts    buildPlan(); five-phase planner; no downgrades
│   │       ├── specgen/
│   │       │   ├── index.ts        renderSpec(), parseTasks(), renderTasks(), slugOf()
│   │       │   └── trace.ts        Traceability checker
│   │       ├── kit/index.ts        buildKit(); assembles the zip file tree
│   │       ├── testing/
│   │       │   ├── arbitraries.ts  fast-check arbitraries for World / deps
│   │       │   └── fixtures.ts     Shared test fixtures
│   │       ├── data/
│   │       │   ├── book.json       Deprecated packages → replacements
│   │       │   └── featured.json   Featured repo slugs for the homepage
│   │       └── index.ts            Public API of @necro/core
│   └── sources/
│       └── src/
│           ├── index.ts            buildWorld(), buildWorldFromManifest(), namesToFetch()
│           ├── github.ts           GitHub API client; fetchRepo(), normalizeRepo()
│           ├── npm.ts              npm registry client; fetchPackage()
│           ├── osv.ts              OSV.dev client; fetchVulns()
│           └── http.ts             Shared HTTP context; timeout, retry, concurrency, allow-list
│
├── infra/
│   ├── template.yaml              Full SAM stack: CloudFront + S3 (OAC) + Lambda
│   ├── template-lite.yaml         LITE SAM stack: single Lambda Function URL only
│   └── placeholder/index.html     S3 placeholder while CloudFront is provisioning
│
├── scripts/
│   ├── bundle.mjs                 esbuild bundler (api / cli / local targets)
│   ├── deploy.sh                  SAM deploy wrapper (LITE=1 for lite stack)
│   ├── smoke.sh                   Post-deploy smoke test
│   ├── precompute-featured.mjs    Regenerates apps/web/public/featured/ snapshots
│   ├── secret-guard.mjs           CI pre-commit check: no secrets in source
│   └── secret-guard.test.mjs      Unit tests for secret-guard
│
├── demo/                          Demo video assets and assembly scripts
├── docs/                          KIRO.md, build-log.md, pbt-findings.md, brief.md, screens/
│
├── .kiro/
│   ├── steering/                  Kiro steering files (this file and its siblings)
│   └── agents/                    Custom Kiro agents (necro-builder, pbt-guardian)
│
├── package.json                   Root; npm workspaces; shared devDependencies
├── tsconfig.base.json             Shared TS config base
├── tsconfig.json                  Root references tsconfig (all packages)
├── vitest.config.ts               Vitest config (covers all workspaces)
└── .nvmrc                         Node version pin
```

## Naming conventions

- TypeScript files: `camelCase.ts` for modules, `PascalCase.tsx` for React components.
- Test files: `*.test.ts` for unit tests, `*.pbt.test.ts` for property-based tests.
- Packages: scoped as `@necro/core`, `@necro/web`; root is `necromancer`.
- Step IDs: `S<phase>.<n>` (e.g. `S0.1`, `S3.2`).
- Finding IDs: `<kind>:<dep>` (e.g. `deprecated:request`), plus `:<vulnId>` for vulnerabilities.

## Where things live by concern

| Concern | Location |
|---|---|
| Shared TypeScript types | `packages/core/src/model/index.ts` |
| Pure scoring / planning logic | `packages/core/src/autopsy/`, `packages/core/src/planner/` |
| External data fetching | `packages/sources/src/` |
| Lambda handler & routing | `apps/api/src/handler.ts` |
| React pages | `apps/web/src/pages/` |
| React shared components | `apps/web/src/components/` |
| Design tokens (CSS variables) | `apps/web/src/index.css` |
| Deprecated-package registry | `packages/core/src/data/book.json` |
| Precomputed featured autopsies | `apps/web/public/featured/` |
| AWS infrastructure | `infra/` |
| Deploy / build scripts | `scripts/` |
| Kiro configuration | `.kiro/` |
