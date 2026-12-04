# Build log

`HH:MM IST | actor | what | credits`

22:32 IST | Claude Code | G0 scaffold: workspace, custom steering, agents, mcp.json, brief | -
22:35 IST | Claude Code | Kiro not installed at 22:35; executor starts packages/core by hand (KILL rule applied early) | -
22:39 IST | Claude Code | CloudFront blocked (account verification). Deleted the empty ROLLBACK_COMPLETE stack; switched to LITE (infra/template-lite.yaml, SERVE_STATIC in apps/api/src/static.ts, hand-written) | -
22:42 IST | Claude Code | LITE deploy OK (nodejs26.x accepted), basic smoke PASS, SiteUrl = Function URL | -
22:50 IST | Claude Code | packages/core hand-written (autopsy, planner-lite, certificate, specgen, kit) + 6 PBT properties (P4a, P8 x2, P10a, P6, P2/P7). P4a caught a real OSV bug, fixed (docs/pbt-findings.md) | -
22:56 IST | Claude Code | packages/sources (GitHub, npm, OSV clients; snapshot EOL), apps/api handler per B14 + 7 handler tests, local.ts, precompute (6/6 featured live) — hand-written | -
