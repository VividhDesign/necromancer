#!/usr/bin/env bash
# Deploy Necromancer: build -> SAM stack (2 passes for SITE_URL) -> S3 upload -> CloudFront invalidation -> smoke test.
set -euo pipefail
cd "$(dirname "$0")/.."

STACK=necromancer
REGION=us-east-1
TEMPLATE=infra/template.yaml
if [ "${LITE:-}" = "1" ]; then TEMPLATE=infra/template-lite.yaml; fi

ENV_FILE="${HOME}/.config/necromancer/deploy.env"     # optional; holds GITHUB_TOKEN=...; never in the repo
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi
GITHUB_TOKEN="${GITHUB_TOKEN:-}"
GIT_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo dev)"

redact() {   # literal (not regex) replacement of the token in any output; the token comes from the environment, not argv
  TOKEN_VALUE="$GITHUB_TOKEN" awk '{ t = ENVIRON["TOKEN_VALUE"]; if (t != "") { while ((i = index($0, t)) > 0) { $0 = substr($0, 1, i - 1) "***" substr($0, i + length(t)) } } print }'
}

stack_output() {
  aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}

sam_deploy() {   # $1 = site url (may be empty)
  PARAMS=("GitSha=$GIT_SHA")
  if [ -n "$1" ]; then PARAMS+=("SiteUrl=$1"); fi
  if [ -n "$GITHUB_TOKEN" ]; then PARAMS+=("GitHubToken=$GITHUB_TOKEN"); fi
  sam deploy --template-file "$TEMPLATE" --stack-name "$STACK" --region "$REGION" \
    --capabilities CAPABILITY_IAM --resolve-s3 --no-confirm-changeset --no-fail-on-empty-changeset \
    --parameter-overrides ${PARAMS[@]+"${PARAMS[@]}"} 2>&1 | redact
}

echo "==> Build ($GIT_SHA)"
npm ci
if [ "${SKIP_WEB:-}" = "1" ]; then rm -rf apps/web/dist && mkdir -p apps/web/dist && cp infra/placeholder/index.html apps/web/dist/index.html; else npm run build; fi
npm run bundle:api
if [ "${LITE:-}" = "1" ]; then rm -rf apps/api/dist/public && cp -R apps/web/dist apps/api/dist/public; fi

echo "==> Deploy stack $STACK"
OLD_URL="$(stack_output SiteUrl 2>/dev/null || true)"
if [ "$OLD_URL" = "None" ]; then OLD_URL=""; fi
sam_deploy "$OLD_URL"
SITE_URL="$(stack_output SiteUrl)"
SITE_URL="${SITE_URL%/}"
if [ "$SITE_URL" != "${OLD_URL%/}" ]; then
  echo "==> Second pass with SITE_URL=$SITE_URL"
  sam_deploy "$SITE_URL"
fi

if [ "${LITE:-}" != "1" ]; then
  BUCKET="$(stack_output BucketName)"
  DIST_ID="$(stack_output DistributionId)"
  WEB=apps/web/dist
  echo "==> Upload site to s3://$BUCKET"
  # 1) hashed assets first, immutable; no --delete so old tabs can still load their chunks
  if [ -d "$WEB/assets" ]; then aws s3 sync "$WEB/assets" "s3://$BUCKET/assets" --region "$REGION" --cache-control "public, max-age=31536000, immutable"; fi
  # 2) everything else except assets and index.html, short cache
  aws s3 sync "$WEB" "s3://$BUCKET" --region "$REGION" --delete --exclude "assets/*" --exclude "index.html" --cache-control "public, max-age=300"
  # 3) index.html last, never cached
  aws s3 cp "$WEB/index.html" "s3://$BUCKET/index.html" --region "$REGION" --cache-control "no-cache" --content-type "text/html; charset=utf-8"
  echo "==> Invalidate CloudFront $DIST_ID"
  aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/" "/index.html" "/featured/*" "/api/*" --query "Invalidation.Id" --output text
fi

echo "==> Smoke test"
SITE_URL="$SITE_URL" ./scripts/smoke.sh
echo "Deployed: $SITE_URL"
