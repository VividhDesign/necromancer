# Video script (under 2:45, your own voice, no music)

How to record: read all six parts in **one** audio file, with a 2-second pause between parts. The screen footage is recorded separately from the live site and fitted to your voice afterwards.

All numbers below are real (the request/request snapshot, 4 Dec 2026).

| # | Time | Screen | Voice |
|---|---|---|---|
| 1 | 0:00 | Dark title card with fog: "Every repo dies. Some come back." | "Some projects don't crash. They just stop. Packages get deprecated, security holes pile up, and the CI service shuts down." |
| 2 | 0:12 | Home page, the featured graves, typing `request/request` | "Necromancer is a coroner for JavaScript repos. Give it a GitHub repo, and it performs an autopsy using four public datasets: GitHub, the npm registry, OSV security advisories, and the Node.js release calendar." |
| 3 | 0:35 | The death certificate, the dial, "What is killing it" | "This is request, the HTTP client a generation of Node apps was built on. It's a Zombie, with a death score of 74. Cause of death: acute poisoning, eight known vulnerabilities, one of them critical. It was last running on Node 10, which reached end of life in 2021." |
| 4 | 1:05 | The resurrection plan timeline, then the quarantine table, then "Raise the dead" with "IT'S ALIVE!" | "Then it plans the resurrection in five phases: prepare the body, exorcise, heal, raise the bones, breathe. It always picks the smallest version that fixes each vulnerability, and it never downgrades. Anything it can't fix safely goes to quarantine for a human. Follow the plan, and the score drops from 74 to 13. Same input, same answer, every time. There's no AI at runtime." |
| 5 | 1:40 | The spec tabs (requirements, design, tasks), then "Download kit" | "And this is the part for Kiro. Necromancer writes a full Kiro spec: requirements in EARS form, a design, and tasks that trace back to every finding. Plus a steering file, a hook that runs the build and tests after each task, and a CI workflow. Unzip it in the repo, open Kiro, and run the tasks." |
| 6 | 2:10 | **Variant A** (`demo/raw/kiro.mp4` exists): a timelapse of Kiro running the tombstone-badge tasks (spec task list, the three hooks in the side panel), then the end card. **Variant B** (no Kiro clip): the sandbox with a pasted `package.json`, then the end card. | **A:** "I also used Kiro on Necromancer itself. From one prompt, Kiro wrote the spec for a new feature, a README badge, and then ran the tasks in Autopilot, with my hooks running the property tests and a secret guard on every step." **B:** "No repo? Paste a package.json in the sandbox and get the same autopsy." Then, for both: "Necromancer. Every repo dies. Some come back." |

End card: **Necromancer** · the live URL · "MIT · Kiroween 2026".

## Rules
- Total under 2:50. If it runs long, cut part 4 first (drop the quarantine sentence).
- No music, no browser bars, no desktop, no email or real name on screen.
- Only real footage. Don't say Necromancer itself was built by Kiro: Kiro built one feature (the README badge), plus steering and hooks. Say only what Kiro did (see `docs/KIRO.md`).

## Building the video
1. Record the voice: read parts 1–6 above in one take, about 2 seconds of silence between parts. Save it as `demo/raw/voice.m4a` (QuickTime or Voice Memos is fine).
2. Footage (already recorded; re-record only if the site changed): `node demo/record.mjs`
3. Cards (already rendered to `demo/out/`): open `demo/title.html` and `demo/endcard.html` in headless Chrome at 1920x1080.
4. Assemble: `node demo/assemble.mjs` → `demo/out/necromancer.mp4`. It prints each part's length and any speed-up or cut. If it says it found too few pauses, re-record with longer pauses.
