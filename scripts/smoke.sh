#!/usr/bin/env bash
# Usage: SITE_URL=https://<id>.cloudfront.net scripts/smoke.sh   -> PASS/FAIL per check, exit 1 on any FAIL
set -uo pipefail
SITE_URL="${SITE_URL:?set SITE_URL}"; SITE_URL="${SITE_URL%/}"
SMOKE_REPO="${SMOKE_REPO:-sindresorhus/is-plain-obj}"
FAILS=0
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

check() {   # name, wanted status, method, path, [json body], [text the body must contain]
  local name="$1" want="$2" method="$3" path="$4" body="${5:-}" pattern="${6:-}" code
  if [ -n "$body" ]; then
    code="$(curl -sS -o "$TMP/out" -w '%{http_code}' -X "$method" -H 'Content-Type: application/json' \
      -H 'Accept: application/json, text/event-stream' --data "$body" --max-time 40 "$SITE_URL$path")" || code="000"
  else
    code="$(curl -sS -o "$TMP/out" -w '%{http_code}' -X "$method" --max-time 40 "$SITE_URL$path")" || code="000"
  fi
  if [ "$code" = "$want" ] && { [ -z "$pattern" ] || grep -qF -- "$pattern" "$TMP/out"; }; then
    echo "PASS  $name"
  else
    echo "FAIL  $name (got $code, wanted $want${pattern:+ and body containing $pattern})"
    FAILS=$((FAILS + 1))
  fi
}


check "home page"          200 GET  "/"                                  ""      "Necromancer"
check "health"             200 GET  "/api/health"                        ""      '"ok":true'
if [ "${SMOKE_ONLY:-}" = "basic" ]; then if [ "$FAILS" -eq 0 ]; then echo "ALL PASS (basic)"; exit 0; fi; echo "$FAILS check(s) failed"; exit 1; fi
check "SPA route"          200 GET  "/autopsy/expressjs/express"         ""      'id="root"'
check "dotted SPA route"   200 GET  "/autopsy/vercel/next.js"            ""      'id="root"'
check "bad repo is 400"    400 GET  "/api/autopsy?repo=not-a-repo"       ""      "INVALID_INPUT"
check "featured index"     200 GET  "/featured/index.json"
check "live autopsy"       200 GET  "/api/autopsy?repo=$SMOKE_REPO"      ""      '"certificate"'

if [ "$FAILS" -eq 0 ]; then echo "ALL PASS"; else echo "$FAILS check(s) failed"; exit 1; fi
