# Build log

`HH:MM IST | actor | what | credits`

22:32 IST | Claude Code | G0 scaffold: workspace, custom steering, agents, mcp.json, brief | -
22:35 IST | Claude Code | Kiro not installed at 22:35; executor starts packages/core by hand (KILL rule applied early) | -
22:39 IST | Claude Code | CloudFront blocked (account verification). Deleted the empty ROLLBACK_COMPLETE stack; switched to LITE (infra/template-lite.yaml, SERVE_STATIC in apps/api/src/static.ts, hand-written) | -
22:42 IST | Claude Code | LITE deploy OK (nodejs26.x accepted), basic smoke PASS, SiteUrl = Function URL | -
22:50 IST | Claude Code | packages/core hand-written (autopsy, planner-lite, certificate, specgen, kit) + 6 PBT properties (P4a, P8 x2, P10a, P6, P2/P7). P4a caught a real OSV bug, fixed (docs/pbt-findings.md) | -
22:56 IST | Claude Code | packages/sources (GitHub, npm, OSV clients; snapshot EOL), apps/api handler per B14 + 7 handler tests, local.ts, precompute (6/6 featured live) — hand-written | -
23:05 IST | Claude Code | apps/web (B13 night scope): home + featured graves, autopsy page (snapshot first, live re-run), sandbox, about, 404; certificate dial + seal + "IT'S ALIVE", findings, plan timeline + quarantine, spec tabs (arrow keys), kit zip via fflate (fixed mtime), share toast. Fonts not inlined (CSP font-src self). Web lib tests (zip determinism). Hand-written; Kiro not installed. | 0
23:06 IST | Claude Code | LITE deploy with apps/web: smoke ALL PASS (home, health, SPA routes, 400 on bad repo, featured, live autopsy) | -
23:09 IST | Claude Code | Dial ring used rAF, which never fires in headless Chrome (empty ring in screenshots); switched to a 30 ms timer + reduced-motion start. README, docs/KIRO.md (honest: no Kiro yet), docs/devpost.md, docs/video-script.md, screenshots via headless Chrome. Hand-written. | 0
23:10 IST | Claude Code | iCloud Desktop sync made duplicate 'classes 2' folders inside node_modules/semver during npm ci, so local tests failed (deployed bundle was built before that; smoke passed). Re-ran npm ci: 23 tests, 6 PBT, typecheck green. | -
23:23 IST | Claude Code | Video tooling in demo/: record.mjs (puppeteer screencast of the live site at 1920x1080, 1.5x zoom, drawn cursor; cut marks per clip), title.html + endcard.html (cards rendered with headless Chrome), assemble.mjs (splits one voice file at its 5 longest pauses with ffmpeg silencedetect, fits each clip by speed-up/hold/marked cut, adds the cards, loudnorm, H.264+AAC). Tested end to end with a macOS `say` placeholder voice: 1:46, 1080p30. Final video waits for the user's own voice. Hand-written. | 0
