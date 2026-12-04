---
inclusion: always
---
# Security rules
- Never write secrets: no .env files, keys or tokens. GITHUB_TOKEN is read from process.env only.
- Outbound hosts allowed: api.github.com, raw.githubusercontent.com, registry.npmjs.org, api.osv.dev, endoflife.date. Nothing else.
- Repo input must match ^[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}$ and must not contain "..".
- npm names go into URLs encoded (scoped: @scope%2Fname). Never build URLs from other user input.
- Never execute or install code from analysed repos; only read manifests.
- No new dependencies without asking the human.
