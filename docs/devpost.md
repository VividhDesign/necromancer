# Devpost text (draft — the user edits and pastes)

**Name:** Necromancer
**Tagline:** Every repo dies. Some come back. A death certificate for any JavaScript repo, and a Kiro spec that raises it.
**Category:** Resurrection
**Built with:** kiro, typescript, react, vite, tailwindcss, aws-lambda, aws-sam, fast-check, node.js
**Try it:** https://6bg7wuhhwqhu5friajmvw7sapu0kdpze.lambda-url.us-east-1.on.aws
**Repo:** https://github.com/VividhDesign/necromancer

## Inspiration

Most open-source projects don't crash. They just stop. Their Node version reaches end of life, packages get deprecated, advisories pile up, and Travis CI shuts its free tier. `request`, `node-sass`, `tslint`, `bower`: tools a whole generation of apps was built on, now graves. Reviving one by hand means hours of reading changelogs and advisories before you write a single line. I wanted a coroner that does the reading, and a necromancer that hands the work to Kiro.

## What it does

- **Autopsy.** You give it a GitHub repo, or paste a `package.json` in the sandbox. It reads four public datasets:
  - the repo files from GitHub;
  - every direct dependency's history from the npm registry;
  - known vulnerabilities from OSV.dev;
  - the Node.js release calendar.
- **Death certificate.** It writes:
  - a death score from 0 to 100, built from seven weighted factors;
  - a label, from Alive to Dead as a doornail;
  - a cause of death;
  - evidence for every finding.
- **Resurrection plan.** It plans the resurrection in five phases: prepare the body, exorcise, heal, raise the bones, breathe.
  - It uses the *smallest* version that fixes each vulnerability and never downgrades.
  - Anything it can't fix safely goes to quarantine for a human.
- **Kiro kit.** It generates a Kiro kit you unzip into the repo:
  - EARS requirements, a design, and tasks that trace back to every finding;
  - a steering file with the resurrection rules;
  - a hook that runs the build and tests after each task;
  - a GitHub Actions workflow when the old CI is dead.
- **Deterministic.** Same input, same answer, every time. No AI at runtime.

## How we built it

- A pure TypeScript core (`packages/core`) with no I/O. It covers:
  - a manifest parser that keeps key order and indentation;
  - OSV range evaluation;
  - the death score;
  - a planner;
  - a spec generator.
- Source clients for GitHub, npm and OSV. They use timeouts, a retry, a concurrency limit, a host allow-list and typed errors.
- One AWS Lambda Function URL that serves the API and the React app, with a strict Content Security Policy.
- Property-based tests with fast-check. Six properties cover determinism under shuffled input, score bounds and monotonicity, byte-for-byte `package.json` round-trips, no downgrades with full coverage, and OSV range evaluation against a literal oracle of the OSV spec.
- Kiro: see the "Built with Kiro" section in `docs/KIRO.md`. **[EDIT after the Kiro session: what Kiro did, honestly.]**

## Challenges we ran into

- **OSV ranges are subtle.** The property test against a literal oracle found a real bug: a `fixed` event after `last_affected` at the same version. My first version said "still vulnerable"; the spec says "fixed". The shrunk counterexample made the fix a one-liner.
- **Time.** I started late, so I cut scope hard. There is no graveyard page and no Kiro Power. The planner uses one group per breaking upgrade instead of peer-dependency clustering.
- **CloudFront needed account verification.** I switched to a single Lambda Function URL that also serves the static app, with the same security headers.
- **GitHub's unauthenticated rate limit** is 60 requests an hour. Famous dead repos are precomputed so the demo always works, and live runs can still be re-run on demand.

## Accomplishments that we're proud of

- A death certificate that is funny *and* correct: every number traces to public evidence.
- A plan that refuses to guess. If no safe version exists, it says so and quarantines the package.
- The kit is byte-identical across runs, and every task in `tasks.md` traces back to a finding.

## What we learned

- Property-based testing pays for itself on spec-heavy logic like version ranges.
- A deterministic core makes the whole product testable: the API, the UI and the kit are thin layers over one pure function.

## What's next

- Peer-dependency clustering, so packages like React and its plugins are raised together.
- Whole-lockfile analysis, not just direct dependencies.
- An MCP server and a Kiro Power, so Kiro can run an autopsy from inside the IDE.
- A "graveyard" of community-submitted resurrections.
