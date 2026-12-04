---
inclusion: auto
name: aws-deploy
description: How Necromancer is hosted on AWS (SAM stack, CloudFront, S3 with OAC, one Lambda Function URL). Use when editing infra/, scripts/deploy.sh or answering hosting questions.
---
# AWS hosting
- One SAM stack `necromancer` in us-east-1 (`infra/template.yaml`): a private S3 bucket read only by CloudFront (OAC), one CloudFront distribution (SPA rewrite function, security headers), one Lambda (Node 26, arm64) behind a public Function URL that serves `/api/*`.
- CloudFront routes `/api/*` to the Lambda and everything else to S3. SPA routes are rewritten to `/index.html`.
- Fallback LITE mode (`infra/template-lite.yaml`): the Lambda alone serves the SPA and the API.
- GITHUB_TOKEN lives in `~/.config/necromancer/deploy.env` (outside the repo) and in the Lambda environment, passed as a NoEcho parameter.

## Rules
- Least privilege: the Lambda has only the basic execution role.
- No new AWS resources without asking the human.
- Deploy only through `scripts/deploy.sh`; check with `scripts/smoke.sh`.
