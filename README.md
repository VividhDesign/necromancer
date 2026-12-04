# Necromancer

**Every repo dies. Some come back.**

Necromancer examines a dead JavaScript repo on GitHub, writes its death certificate, and then writes a **Kiro spec** that brings it back to life, one verified step at a time.

- **Live:** https://6bg7wuhhwqhu5friajmvw7sapu0kdpze.lambda-url.us-east-1.on.aws

**Demo video (2:35):** https://youtu.be/sjpltVQNRT4
- **Category:** Resurrection, Kiroween 2026
- **License:** MIT

![Home page](docs/screens/home.png)
![Death certificate for request/request](docs/screens/certificate.png)

## What it does

1. **Autopsy.** Give it `owner/repo` (or paste a `package.json` in the sandbox). It reads:
   - the repo's `package.json`, `.nvmrc`, `.node-version` and `.travis.yml` from GitHub;
   - each direct dependency from the npm registry: versions, deprecations, `engines.node`, peer ranges;
   - known vulnerabilities from OSV.dev;
   - Node.js release and end-of-life dates (a committed snapshot of endoflife.date).
2. **Death certificate.**
   - The death score runs from 0 (alive) to 100 (dead) and combines seven weighted factors: vulnerabilities, deprecated packages, major versions behind, Node runtime, tooling, staleness and archived status.
   - The certificate gives a label (Alive, Pale, Undead, Zombie, Dead as a doornail), a cause of death and contributing factors.
   - Every finding links to its evidence.
3. **Resurrection plan.** Five phases:
   - **Prepare the body:** runtime, CI and lockfile.
   - **Exorcise:** dead packages, and the *smallest* version that fixes each vulnerability.
   - **Heal:** upgrades within the same release line.
   - **Raise the bones:** breaking upgrades, one at a time.
   - **Breathe:** build and test.

   It never downgrades. Anything it cannot fix safely goes to **quarantine**, with a reason, for a human to decide.
4. **Kiro kit.** A zip you unzip at the repo root:
   - `.kiro/specs/resurrect-<repo>/requirements.md`, one requirement per phase, with an EARS acceptance criterion for each step;
   - `design.md`;
   - `tasks.md`, where every task traces back to the findings it fixes;
   - `.kiro/steering/resurrection.md`, the rules: one phase at a time, never downgrade, never weaken tests;
   - a verify hook that runs install, build and test after each task;
   - `.nvmrc` with the target Node LTS;
   - a GitHub Actions workflow, when the repo's CI is dead;
   - `RESURRECTION.md`.

   Open the folder in Kiro and run the tasks.
5. **README badge.** `GET /api/badge?repo=owner/name` returns a live SVG badge. The certificate has a **Copy badge** button for the Markdown. Kiro built this feature from its own spec; see `.kiro/specs/tombstone-badge/`.

   [![Necromancer](https://6bg7wuhhwqhu5friajmvw7sapu0kdpze.lambda-url.us-east-1.on.aws/api/badge?repo=request/request)](https://6bg7wuhhwqhu5friajmvw7sapu0kdpze.lambda-url.us-east-1.on.aws/autopsy/request/request)

The result is deterministic: the same input gives the same answer every time. There is no AI at runtime, and every number comes from public data.

## How it works

```
GitHub ─┐
npm ────┼─► packages/sources ─► World (plain JSON) ─► packages/core (pure) ─► AutopsyResult ─► kit (.kiro spec)
OSV ────┤                                              autopsy · score · plan · specgen
Node EOL┘
```

| Path | What it holds |
|---|---|
| `packages/core` | Pure TypeScript: no I/O, `now` is injected. Manifest parser that keeps key order and indentation, OSV range evaluation, death score, planner, spec generator, kit builder. |
| `packages/sources` | GitHub, npm and OSV clients. 8 s timeout, one retry, concurrency 8, a 25 s overall deadline, typed `SourceError`s and a host allow-list. |
| `apps/api` | One AWS Lambda (Node.js, arm64) behind a Function URL: `GET /api/health`, `GET /api/autopsy?repo=`, `POST /api/autopsy-manifest`. It also serves the SPA with a strict CSP. |
| `apps/web` | Vite, React 19, Tailwind v4 and react-router. The kit zip is built in the browser with fflate and is byte-identical across runs. |
| `apps/web/public/featured/` | Precomputed autopsies of famous dead repos, so the demo works even when GitHub rate-limits live runs. |

## Correctness: property-based tests (fast-check)

| Property | What it checks |
|---|---|
| **P4a** | OSV range evaluation agrees with a literal implementation of the OSV spec's walk. *This caught a real bug: `fixed` after `last_affected` at the same version. See [docs/pbt-findings.md](docs/pbt-findings.md).* |
| **P8** | The death score is an integer in [0, 100] and monotone in every factor, and the labels are monotone. |
| **P8** | The projected score is never above the current score, and "majors behind" is never negative, for any generated world. |
| **P10a** | `package.json` round-trips byte for byte: key order, indentation and final newline. |
| **P6** | The autopsy is deterministic, also after shuffling every key and array order in the input. |
| **P2/P7** | No downgrades. Every non-info finding is fixed by a step or quarantined. Steps chain from the resolved version to the goal. |

```bash
npm ci
npm run typecheck
npm test
npm run test:pbt        # PBT_RUNS=1000 npm run test:pbt for a long run
```

## Run locally

```bash
npm ci
npm run dev:api         # API on http://localhost:8787
npm run dev:web         # web on http://localhost:5173, proxies /api
```

To refresh the featured snapshots, run `npm run precompute`. It calls GitHub, npm and OSV live.

## Deploy (AWS SAM)

```bash
LITE=1 ./scripts/deploy.sh
```

This deploys one Lambda Function URL that serves both the SPA and `/api`. `infra/template.yaml` is the CloudFront + S3 version. An optional read-only GitHub token can live in `~/.config/necromancer/deploy.env`, outside the repo; it is never committed.

## Built with Kiro

The core was written by hand before Kiro was installed. Kiro then:
- generated three steering docs;
- created the repo's three hooks: property tests on save, a spec-traceability check after each task, and a pre-write secret guard;
- built the **tombstone badge** feature end to end from its own spec (`.kiro/specs/tombstone-badge/`): requirements, then design, then tasks, run in Autopilot.

See [docs/KIRO.md](docs/KIRO.md) for exactly what Kiro did and what was written by hand. The build log is [docs/build-log.md](docs/build-log.md).

## License

MIT. See [LICENSE](LICENSE).
