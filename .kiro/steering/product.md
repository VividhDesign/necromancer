---
inclusion: always
---
# Product

## What Necromancer is

Necromancer examines a dead JavaScript repository on GitHub, issues a **death certificate** with a numeric health score, and generates a **Kiro spec** (requirements, tasks, steering and a verify hook) that walks Kiro through bringing the repo back to life, one verified step at a time.

The result is deterministic: the same input always produces the same output. There is no AI at runtime; every number comes from public data.

## User flows

1. **Repo autopsy** – user enters `owner/repo`; the app fetches live data from GitHub, npm and OSV.dev, then shows the death certificate, findings and resurrection plan.
2. **Sandbox** – user pastes a `package.json` directly; sources are fetched from npm and OSV but not GitHub.
3. **Featured repos** – precomputed autopsies (famous dead repos) work even when GitHub rate-limits live runs.
4. **Kit download** – user downloads a zip they unzip at the repo root and open in Kiro to run the tasks.

## Core concepts

| Term | Plain meaning |
|---|---|
| Death Score | 0 = healthy, 100 = dead; integer combination of seven weighted factors |
| Death label | Alive / Pale / Undead / Zombie / Dead as a doornail |
| Cause of death | The dominant factor driving the score |
| Death certificate | The full scored report: score, label, factors, obituary, projected score |
| Resurrection plan | Five ordered phases of steps that fix every finding or quarantine it |
| Quarantine | A finding the planner cannot fix safely; left for a human to decide |
| Resurrection kit | The zip: Kiro spec, steering file, verify hook, `.nvmrc`, optional CI workflow |

## Five resurrection phases

| # | Name | What it covers |
|---|---|---|
| 0 | Prepare the body | Runtime upgrade, replace dead CI, add lockfile |
| 1 | Exorcise | Remove deprecated packages; use the smallest safe replacement |
| 2 | Heal | Bump to the smallest version that fixes each vulnerability |
| 3 | Raise the bones | Breaking major-version upgrades, one at a time |
| 4 | Breathe | `npm install && npm run build --if-present && npm test --if-present` |

**Invariants:** the planner never downgrades. Every non-info finding is either fixed by a step or quarantined with a reason.

## Score factors

Seven weighted factors, each normalised to [0, 1] and combined into an integer score in [0, 100]:
`vulns`, `deprecated`, `majors` (major versions behind), `runtime` (Node EOL), `tooling` (dead CI), `stale` (last push), `archived`.

The projected score is computed on the goal state after all plan steps; it is never higher than the current score and "majors behind" is never negative.

## Tone

Spooky first, plain second. Every themed term shows its plain meaning (subtitle or tooltip) on first use. The app respects maintainers: obituaries are affectionate, deprecations are described as deliberate decisions.
