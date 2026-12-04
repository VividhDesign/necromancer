# Built with Kiro

This page says what Kiro did in this project and what was written by hand. Every claim points to a file or a line in [build-log.md](build-log.md).

> **Status at 23:10 IST, 4 Dec 2026.** Kiro was not installed on the build machine when work started, so all of the code so far was **written by hand** (by Claude Code, working from the plan). Every hand-written step is logged in `build-log.md`. Sections marked **[after the Kiro session]** are filled in only with what Kiro actually does.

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
- **This repo:** the source of truth is `docs/brief.md`, a contract-level spec (data model, score formula, planner rules, kit format, correctness properties). **[after the Kiro session: the spec Kiro generated from it, and which tasks Kiro ran.]**

## 3. Steering

`.kiro/steering/` has five files, written by hand from the plan:

| File | What it tells Kiro |
|---|---|
| `security.md` | No secrets, an outbound host allow-list, strict repo-name input, never run code from analysed repos, no new dependencies |
| `testing-pbt.md` | Which fast-check properties must hold and how to run them |
| `book-of-the-dead.md` | The curated list of dead packages and their replacements |
| `ui-design.md` | The visual language: colours, type, motion, accessibility |
| `aws-deploy.md` | How the SAM stack is hosted, including the LITE fallback |

**[after the Kiro session: "Generate Steering Docs" output, if run.]**

## 4. Hooks

- **Product:** every kit ships a verify hook (`postTaskExecution`, runs the build and tests).
- **This repo:** **[after the Kiro session: hooks H1–H3, or "none".]**

## 5. Custom agents and Kiro CLI

`.kiro/agents/` has two agents, written by hand:

- `necro-builder.json`: implements one unchecked spec task at a time, tests first. It may run only `npm`, `vitest`, `tsc` and `node scripts/*`, and may not edit `infra/`, `scripts/`, `.github/` or `docs/`.
- `pbt-guardian.json`: runs the property tests and writes failures to `docs/pbt-findings.md`. It never edits code.

**[after the Kiro session: whether kiro-cli ran either agent.]**

## 6. MCP

`.kiro/settings/mcp.json` configures the AWS Documentation MCP server, for questions about Lambda Function URLs and SAM. **[after the Kiro session: whether Kiro used it.]** Necromancer's own MCP server was cut for time.

## 7. Property-based testing

Six fast-check properties live in `packages/core/src/autopsy/core.pbt.test.ts`. They are listed in the README. One found a real bug: OSV range evaluation said "still vulnerable" when a `fixed` event came after `last_affected` at the same version. See [pbt-findings.md](pbt-findings.md). This was found by the test suite, run by hand, not by a Kiro agent.

## 8. Powers

Cut for time.

## Credits used

See the last column of [build-log.md](build-log.md). So far: 0.
