# PBT findings

Every real property-test failure, newest last.

## 22:50 IST — P4a `fixed` after `last_affected` at the same version
- Counterexample (shrunk): events `[introduced 3.5.6-alpha.1, last_affected 3.5.6-alpha.1, fixed 3.5.6-alpha.1]`, version `3.5.6-alpha.1` · seed -1529689230. Second run found `[last_affected 3.1.6, introduced 3.1.6, introduced 0, fixed 3.1.6]` @ 3.1.6 · seed 1900949290.
- Root cause: `intervalsOf` closed the interval inclusively at `last_affected` and then ignored the later `fixed` because no interval was open. The OSV walk applies `fixed` (v ≥ F → not affected) after `last_affected`, so v = F is not affected.
- Fix: a `fixed` event now turns any earlier inclusive end at the same version into an exclusive one (`packages/core/src/autopsy/osv.ts`). Found and fixed by Claude Code (Kiro not installed tonight).
- Status: fixed; P4a green at 4 × 500 runs.
