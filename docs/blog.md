# I asked Kiro to add a feature to my hackathon project. It wrote the spec, ran the tasks, and my hooks checked every step.

For Kiroween 2026 I built **Necromancer**, a coroner for dead JavaScript repos. You give it a GitHub repo and it writes a death certificate: a death score from 0 to 100, a cause of death, and evidence for every finding. It then plans a resurrection and generates a **Kiro spec** (requirements, design and traced tasks) so Kiro can bring the repo back to life.

- Live: https://6bg7wuhhwqhu5friajmvw7sapu0kdpze.lambda-url.us-east-1.on.aws
- Code: https://github.com/VividhDesign/necromancer
- Demo video: https://youtu.be/sjpltVQNRT4

Try `request/request`, the HTTP client a generation of Node apps was built on. It's a **Zombie, death score 74**: eight known vulnerabilities, one critical, last running on Node 10.

## Where Kiro came in

I wrote the core engine by hand before I installed Kiro. That covers the parser, the OSV range checks, the score and the planner. Then I used Kiro for the next part of the project, and I want to be exact about what it did.

**1. Steering.** "Generate Steering Docs" read the repo and wrote `product.md`, `tech.md` and `structure.md`. They sit next to my own steering files with the resurrection rules, such as "never downgrade" and "same input, same output".

**2. Hooks, from one sentence each.**
- `pbt-on-save` runs the fast-check property tests whenever a core file is saved.
- `spec-sync-check` checks after every spec task that each task still traces to a requirement.
- `secret-guard` is a pre-write hook that blocks anything that looks like a key.

**3. A whole feature from a spec: the tombstone badge.** I asked for a README badge that shows a repo's death score. Kiro's spec agent wrote EARS requirements, a design and a task list, and then ran 7 task groups in **Autopilot** in about 27 minutes. The screen recording shows all three hooks firing as it worked. The result was:
- a pure SVG renderer;
- an `/api/badge` route that never breaks a README image;
- a "Copy badge" button;
- 26 unit tests and 2 property tests.

I committed it unchanged. You can try it at `/api/badge?repo=request/request`.

## What I learned

- **Specs make the AI's work reviewable.** I didn't review a diff of a thousand lines. I reviewed requirements, then a design, then tasks, and each step was small enough to check.
- **Hooks are guardrails you write once.** Property tests on every save caught mistakes before I ever saw them.
- **Kiro fits the product's own idea.** Necromancer's output is a Kiro spec, so reviving a dead repo becomes "unzip the kit, open Kiro, run the tasks".

Every repo dies. Some come back.

#kiro #KiroweenHackathon26
