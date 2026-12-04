# Built with Kiro

This page says what Kiro did in this project and what was written by hand. Every claim points to a file or a line in [build-log.md](build-log.md).

> **Who wrote what.** Kiro was not installed on the build machine when work started, so the core, the sources, the API, the web app and the deploy were **written by hand** (by Claude Code, working from the plan). Kiro was installed on the night of 4–5 Dec 2026. In the Kiro IDE it generated three steering docs and created the three hooks of this repo. It also wrote and implemented one feature end to end from its own spec: the **tombstone badge** (section 2). Every step is logged in `build-log.md`, by its actor.

## 1. The product is a Kiro tool

Necromancer's output is a Kiro project. For every autopsy it writes a kit (see `packages/core/src/kit/` and `packages/core/src/specgen/`):

| File in the kit | Kiro feature |
|---|---|
| `.kiro/specs/resurrect-<repo>/requirements.md` | Spec requirements: one requirement per phase, with an EARS acceptance criterion for each step |
| `.kiro/specs/resurrect-<repo>/design.md` | Spec design: target runtime, goal versions, quarantine, the verify command |
| `.kiro/specs/resurrect-<repo>/tasks.md` | Spec tasks: every task names the requirements and findings it fixes |
| `.kiro/steering/resurrection.md` | Steering: one phase at a time, never downgrade, never weaken or skip tests |
| `.kiro/hooks/resurrection-verify.kiro.hook` | Hook: after each task, run `npm install && npm run build --if-present && npm test --if-present` |

So the resurrection itself is done in Kiro: unzip the kit at the repo root, open the folder in Kiro, open the spec and run the tasks. The spec is built from evidence (npm, OSV, GitHub, Node release dates), not guessed, and it is byte-identical for the same input.

## 2. Specs vs vibe coding

- **Product:** the generated spec is the whole point. A dead repo is a bad place to vibe code, because every change can break something you can't see. Small tasks that each trace to a finding, with a verify hook after each one, are the safe way to raise it.
- **This repo:** the source of truth for the hand-written core is `docs/brief.md`, a contract-level spec (data model, score formula, planner rules, kit format, correctness properties).
- **A feature Kiro built from a spec:** `.kiro/specs/tombstone-badge/`. One prompt asked for a README badge ("necromancer | Zombie 74") that maintainers can embed. Kiro's Spec agent, in Requirements-first mode, then did the following:
  - It wrote `requirements.md`: 106 lines in EARS form, with a glossary.
  - It wrote `design.md`: 242 lines.
  - It wrote `tasks.md`: 8 task groups, and every task names the criteria it covers as `_Requirements: x.y_`.
  - After each document was approved, it ran tasks 1–7 in Autopilot (about 27 minutes). It skipped the optional task 8, a manual smoke test, which was checked by hand after the deploy.
- **What Kiro's code does:**
  - `packages/core/src/autopsy/badge.ts`: a pure `renderBadge` and `fallbackBadge`, plus `xmlEscape` and a color per death label.
  - `badge.test.ts`: 26 unit tests.
  - `badge.pbt.test.ts`: two fast-check properties. The output is well-formed XML for any label, score and text, and it is deterministic.
  - `GET /api/badge` in `apps/api/src/handler.ts`, with 4 handler tests. On any error it returns a grey "unknown" badge with status 200, so README images never break.
  - A **Copy badge** button on the death certificate, in `apps/web/src/components/Certificate.tsx`.
- **What Kiro changed in a hand-written script:** Kiro also changed `scripts/check-traceability.mjs` so that it reads acceptance criteria numbered `1.1` (its own style). Claude Code then made the same script accept Kiro's `[~]` (queued) task marker.
- **Checks:** all of the work was checked by hand afterwards: 53 unit tests and 8 properties pass, and typecheck and build are clean. It was committed unchanged in `b6ecfa0`.

## 3. Steering

`.kiro/steering/` has eight files. Five were written by hand from the plan:

| File | What it tells Kiro |
|---|---|
| `security.md` | No secrets, an outbound host allow-list, strict repo-name input, never run code from analysed repos, no new dependencies |
| `testing-pbt.md` | Which fast-check properties must hold and how to run them |
| `book-of-the-dead.md` | The curated list of dead packages and their replacements |
| `ui-design.md` | The visual language: colours, type, motion, accessibility |
| `aws-deploy.md` | How the SAM stack is hosted, including the LITE fallback |

Three were written by Kiro's **Generate Steering Docs** after it read the code: `product.md`, `tech.md` and `structure.md`, 276 lines in all. They were committed unchanged in `58a8e91`.

## 4. Hooks

- **Product:** every kit ships a verify hook (`postTaskExecution`, runs the build and tests).
- **This repo:** three hooks in `.kiro/hooks/`. Each was created by Kiro from a one-sentence description ("Ask Kiro to create a hook"); the descriptions are in `PLAN.md`. All three were enabled while Kiro ran the tombstone-badge tasks, and the screen recording of that run shows Kiro's "Run Command Hook" step for secret-guard, pbt-on-save and spec-sync-check, so they actually fired.
  - `pbt-on-save` (`PostFileSave`, `packages/core/src/*.ts`): runs `npm run test:pbt:quick`, the property tests at 50 runs.
  - `spec-sync-check` (`PostTaskExec`): runs `node scripts/check-traceability.mjs .kiro/specs`. It fails if a task cites a requirement that doesn't exist, has a duplicate id or has a broken checkbox.
  - `secret-guard` (`PreToolUse`, on write tools): runs `node scripts/secret-guard.mjs`, which blocks writes of `.env` files, private keys, AWS keys and GitHub tokens (exit code 2).

## 5. Custom agents and Kiro CLI

`.kiro/agents/` has two agents, written by hand:

- `necro-builder.json`: implements one unchecked spec task at a time, tests first. It may run only `npm`, `vitest`, `tsc` and `node scripts/*`, and may not edit `infra/`, `scripts/`, `.github/` or `docs/`.
- `pbt-guardian.json`: runs the property tests and writes failures to `docs/pbt-findings.md`. It never edits code.

kiro-cli was not run; these two agents are config only.

## 6. MCP

`.kiro/settings/mcp.json` configures the AWS Documentation MCP server, for questions about Lambda Function URLs and SAM. In the Kiro IDE it shows as connected, with 5 tools. There is no record that Kiro called it during the badge spec, so no use is claimed. Necromancer's own MCP server was cut for time.

## 7. Property-based testing

Six fast-check properties live in `packages/core/src/autopsy/core.pbt.test.ts`. They are listed in the README. One found a real bug: OSV range evaluation said "still vulnerable" when a `fixed` event came after `last_affected` at the same version. See [pbt-findings.md](pbt-findings.md). This was found by the test suite, run by hand, not by a Kiro agent.

## 8. Powers

Cut for time.

## Credits used

See the last column of [build-log.md](build-log.md). The tombstone-badge spec session used about 18.4 credits, by Kiro's own estimate in the chat panel. The steering and hook sessions were not counted separately. Everything ran on the Kiro Free plan.
