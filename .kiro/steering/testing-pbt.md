---
inclusion: fileMatch
fileMatchPattern: "packages/core/**/*.ts"
---
# Testing rules (packages/core)
- Unit tests in *.test.ts; properties in *.pbt.test.ts named after docs/brief.md B8 ("P4 minimal safe version matches oracle").
- numRuns = Number(process.env.PBT_RUNS ?? 200). Print the seed on failure.
- Never weaken a property to make it pass. Fix the code, or log the counterexample in docs/pbt-findings.md and ask.
- Core is pure: no Date.now(), Math.random(), network or fs. `now` is a parameter.
- Every output collection is sorted deterministically (name, then semver).
