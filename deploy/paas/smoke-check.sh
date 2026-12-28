#!/usr/bin/env bash
# Non-destructive cutover smoke checks for Autosell Auto-web.
# Does not read or print secrets. Does not write inventory or env files.
#
# Usage:
#   bash deploy/paas/smoke-check.sh hygiene
#   bash deploy/paas/smoke-check.sh gh
#   BASE_URL=https://staging.example bash deploy/paas/smoke-check.sh http
#   BASE_URL=https://staging.example bash deploy/paas/smoke-check.sh all
#
# Env:
#   BASE_URL            staging/production origin (required for http/all)
#   EXPECTED_COUNT      listed vehicles (default: snapshot count or 133)
#   VEHICLE_SLUG        detail page slug (default: first snapshot slug or kia-forte-premium-2019)
#   GITHUB_REPOSITORY   owner/repo (default: mg22mex/auto-web)
#   WORKFLOW_FILE       default deploy-snapshot.yml

set -euo pipefail
set +x

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

MODE="${1:-all}"
REPO="${GITHUB_REPOSITORY:-mg22mex/auto-web}"
WORKFLOW_FILE="${WORKFLOW_FILE:-deploy-snapshot.yml}"
ARTIFACT_NAME="${SNAPSHOT_ARTIFACT_NAME:-autosell-vehicles-snapshot}"

# Seed-only slugs from src/lib/inventory/seed.ts that are NOT in the live snapshot.
SEED_ONLY_SLUGS=(
  gmc-sierra-at4-2020
  nissan-march-active-2020
  chevrolet-tahoe-high-country-2021
  chevrolet-blazer-2019
  toyota-rav4-xle-2022
)

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "OK: $*"; }

snapshot_count() {
  if [[ -f "$ROOT/data/vehicles.json" ]]; then
    node --input-type=module -e '
      import { readFileSync } from "node:fs";
      const parsed = JSON.parse(readFileSync("data/vehicles.json", "utf8"));
      const vehicles = Array.isArray(parsed) ? parsed : parsed.vehicles || [];
      const listed = vehicles.filter((v) => v.status === "Available");
      process.stdout.write(String(listed.length));
    '
  else
    printf '133'
  fi
}

snapshot_slug() {
  if [[ -n "${VEHICLE_SLUG:-}" ]]; then
    printf '%s' "$VEHICLE_SLUG"
    return
  fi
  if [[ -f "$ROOT/data/vehicles.json" ]]; then
    node --input-type=module -e '
      import { readFileSync } from "node:fs";
      const parsed = JSON.parse(readFileSync("data/vehicles.json", "utf8"));
      const vehicles = Array.isArray(parsed) ? parsed : parsed.vehicles || [];
      const listed = vehicles.find((v) => v.status === "Available" && v.slug);
      if (!listed) process.exit(1);
      process.stdout.write(listed.slug);
    '
  else
    printf 'kia-forte-premium-2019'
  fi
}

check_hygiene() {
  echo "== hygiene =="
  git check-ignore -q data/vehicles.json || fail "data/vehicles.json is not gitignored"
  ok "data/vehicles.json is gitignored"

  if git ls-files --error-unmatch data/vehicles.json >/dev/null 2>&1; then
    fail "data/vehicles.json is tracked by git"
  fi
  ok "data/vehicles.json is not tracked"

  if git ls-files --error-unmatch .env >/dev/null 2>&1; then
    fail ".env is tracked by git"
  fi
  ok ".env is not tracked"

  # Local process env: names only.
  if [[ -n "${DB_HOST:-}" || -n "${DB_PASSWORD:-}" ]]; then
    fail "DB_HOST or DB_PASSWORD is set in this shell (PaaS runtime must omit DB_*)"
  fi
  ok "current shell has no DB_HOST / DB_PASSWORD"

  if [[ -f "$ROOT/.env.production.example" ]] && grep -Eq '^[[:space:]]*DB_(HOST|PASSWORD|USER|NAME|PORT)=' "$ROOT/.env.production.example"; then
    fail ".env.production.example contains DB_* assignments"
  fi
  ok ".env.production.example has no DB_* assignments"

  echo "On the PaaS dashboard / one-off shell, confirm runtime env has no DB_HOST or DB_PASSWORD:"
  echo "  printenv | awk -F= '/^DB_(HOST|PASSWORD|USER|NAME|PORT)=/ { print \$1 }'"
}

check_gh() {
  echo "== github actions =="
  command -v gh >/dev/null 2>&1 || fail "gh CLI is not installed"
  gh auth status >/dev/null 2>&1 || fail "gh is not authenticated (run: gh auth login -h github.com)"

  if ! git cat-file -e "origin/main:.github/workflows/${WORKFLOW_FILE}" 2>/dev/null; then
    echo "WARN: .github/workflows/${WORKFLOW_FILE} is not on origin/main yet."
    echo "      Commit and push the pipeline before workflow_dispatch."
  fi

  echo "Dispatch:"
  echo "  gh workflow run ${WORKFLOW_FILE} --repo ${REPO} --ref main"
  echo "Inspect:"
  echo "  gh run list --repo ${REPO} --workflow=${WORKFLOW_FILE} --limit 5"
  echo "  gh run watch --repo ${REPO} \$(gh run list --repo ${REPO} --workflow=${WORKFLOW_FILE} --limit 1 --json databaseId --jq '.[0].databaseId')"
  echo "Artifact:"
  echo "  gh api repos/${REPO}/actions/artifacts --jq '.artifacts[] | select(.name==\"${ARTIFACT_NAME}\") | {id,name,expired,created_at,size_in_bytes}'"

  if [[ "${RUN_GH_DISPATCH:-}" == "1" ]]; then
    gh workflow run "$WORKFLOW_FILE" --repo "$REPO" --ref main
    ok "workflow_dispatch requested"
  else
    ok "printed gh commands (set RUN_GH_DISPATCH=1 to dispatch)"
  fi

  if gh api "repos/${REPO}/actions/artifacts?name=${ARTIFACT_NAME}&per_page=5" \
    --jq '.artifacts[] | select(.expired==false) | .id' | grep -q .; then
    ok "unexpired ${ARTIFACT_NAME} artifact exists"
  else
    echo "WARN: no unexpired ${ARTIFACT_NAME} artifact found yet"
  fi
}

http_code() {
  local url="$1"
  curl -sS -o /dev/null -w '%{http_code}' --max-time 45 "$url"
}

fetch_body() {
  local url="$1"
  local out="$2"
  curl -sS -L --max-time 60 -o "$out" "$url"
}

contains_seed_only() {
  local file="$1"
  python3 - "$file" "${SEED_ONLY_SLUGS[@]}" << 'PY'
import re, sys
html = open(sys.argv[1], encoding="utf-8", errors="replace").read()
seed = sys.argv[2:]
# Exact slug match only. Live inventory may append ids, e.g.
# chevrolet-tahoe-high-country-2021-7812
found = []
for slug in seed:
    if re.search(rf"(?:/vehiculo/|[\"']){re.escape(slug)}(?:[\"'/?#\\s]|$)", html):
        found.append(slug)
if found:
    print("seed-only slugs:", ", ".join(found))
    sys.exit(0)
sys.exit(1)
PY
}

check_http() {
  echo "== http =="
  : "${BASE_URL:?BASE_URL is required, e.g. https://staging.example}"
  BASE_URL="${BASE_URL%/}"
  command -v curl >/dev/null 2>&1 || fail "curl is required"

  local expected="${EXPECTED_COUNT:-$(snapshot_count)}"
  local slug
  slug="$(snapshot_slug)"
  local tmp
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' RETURN

  local code
  code="$(http_code "$BASE_URL/")"
  [[ "$code" == "200" ]] || fail "/ returned HTTP $code"
  fetch_body "$BASE_URL/" "$tmp/home.html"
  if contains_seed_only "$tmp/home.html"; then
    fail "/ contains seed-only fallback slugs"
  fi
  grep -Eq 'Audi|Can-am|BMW' "$tmp/home.html" || fail "/ is missing snapshot-only inventory markers (Audi/BMW/Can-am)"
  ok "/ HTTP 200 and no seed-only fallback markers"

  code="$(http_code "$BASE_URL/catalogo")"
  [[ "$code" == "200" ]] || fail "/catalogo returned HTTP $code"
  fetch_body "$BASE_URL/catalogo" "$tmp/catalogo.html"
  if contains_seed_only "$tmp/catalogo.html"; then
    fail "/catalogo contains seed-only fallback slugs"
  fi
  local catalog_count
  catalog_count="$(
    python3 - "$tmp/catalogo.html" << 'PY'
import re, sys
html = open(sys.argv[1], encoding="utf-8", errors="replace").read()
slugs = set(re.findall(r"/vehiculo/([a-z0-9-]+)", html))
print(len(slugs))
PY
  )"
  [[ "$catalog_count" == "$expected" ]] || fail "/catalogo listed ${catalog_count} slugs; expected ${expected}"
  ok "/catalogo HTTP 200 with ${catalog_count} vehicle slugs"

  code="$(http_code "$BASE_URL/catalogo?make=Ford")"
  [[ "$code" == "200" ]] || fail "/catalogo?make=Ford returned HTTP $code"
  fetch_body "$BASE_URL/catalogo?make=Ford" "$tmp/filter.html"
  grep -Fq 'Mostrando' "$tmp/filter.html" || fail "/catalogo?make=Ford missing result count markup"
  ok "/catalogo?make=Ford HTTP 200"

  code="$(http_code "$BASE_URL/vehiculo/${slug}")"
  [[ "$code" == "200" ]] || fail "/vehiculo/${slug} returned HTTP $code"
  fetch_body "$BASE_URL/vehiculo/${slug}" "$tmp/vehicle.html"
  grep -Eq 'https://www\.autosell\.mx/public/uploads/catalogo|https%3A%2F%2Fwww\.autosell\.mx%2Fpublic%2Fuploads%2Fcatalogo' "$tmp/vehicle.html" \
    || fail "/vehiculo/${slug} missing autosell.mx catalogo image URLs"
  if contains_seed_only "$tmp/vehicle.html"; then
    fail "/vehiculo/${slug} contains seed-only fallback slugs"
  fi
  ok "/vehiculo/${slug} HTTP 200 with CDN catalogo images"
}

case "$MODE" in
  hygiene) check_hygiene ;;
  gh) check_gh ;;
  http) check_http ;;
  all)
    check_hygiene
    check_gh || true
    if [[ -n "${BASE_URL:-}" ]]; then
      check_http
    else
      echo "Skip HTTP checks (set BASE_URL=https://<staging-host>)"
    fi
    ;;
  *)
    echo "Usage: $0 {hygiene|gh|http|all}" >&2
    exit 2
    ;;
esac
