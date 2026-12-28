#!/usr/bin/env bash
# Download the latest autosell-vehicles-snapshot artifact into data/vehicles.json.
# Run on the PaaS build host BEFORE `npm run build` so generateStaticParams
# and Cache Components see live inventory. Runtime still reads the local file
# and never receives DB_* credentials.
#
# Required:
#   SNAPSHOT_GITHUB_TOKEN  fine-grained PAT with Actions: Read on this repo
#   GITHUB_REPOSITORY      owner/repo (Railway/Render can set this)
#
# Optional:
#   SNAPSHOT_ARTIFACT_NAME default autosell-vehicles-snapshot
#   SKIP_SNAPSHOT_FETCH=1  keep an already-present data/vehicles.json

set -euo pipefail
set +x

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if [[ "${SKIP_SNAPSHOT_FETCH:-}" == "1" ]]; then
  echo "SKIP_SNAPSHOT_FETCH=1 — leaving data/vehicles.json unchanged"
  if [[ ! -s "$ROOT/data/vehicles.json" ]]; then
    echo "SKIP_SNAPSHOT_FETCH=1 but data/vehicles.json is missing; refusing seed fallback" >&2
    exit 1
  fi
  node "$ROOT/deploy/worker/validate-snapshot.mjs" "$ROOT/data/vehicles.json"
  exit 0
fi

# Prefer the dedicated PaaS secret. GITHUB_TOKEN is accepted only as a fallback
# when the build host already injects an Actions-read token.
TOKEN="${SNAPSHOT_GITHUB_TOKEN:-${GITHUB_TOKEN:-}}"
if [[ -z "$TOKEN" ]]; then
  echo "SNAPSHOT_GITHUB_TOKEN (Actions: Read) is required to fetch the snapshot artifact" >&2
  echo "Refusing to continue without a snapshot; the app would otherwise serve the 8-car seed." >&2
  exit 1
fi
REPO="${GITHUB_REPOSITORY:-}"
if [[ -z "$REPO" ]]; then
  echo "GITHUB_REPOSITORY (owner/repo) is required" >&2
  exit 1
fi

NAME="${SNAPSHOT_ARTIFACT_NAME:-autosell-vehicles-snapshot}"
API="https://api.github.com/repos/${REPO}/actions/artifacts?name=${NAME}&per_page=100"

if ! command -v curl >/dev/null 2>&1; then
  echo "curl is required" >&2
  exit 1
fi

TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

AUTH_HEADER="Authorization: Bearer ${TOKEN}"
ACCEPT_HEADER="Accept: application/vnd.github+json"

echo "Looking up latest artifact '${NAME}' on ${REPO}"
curl -fsSL -H "$AUTH_HEADER" -H "$ACCEPT_HEADER" -H "X-GitHub-Api-Version: 2022-11-28" \
  "$API" -o "$TMP/artifacts.json"

ARCHIVE_URL="$(
  node --input-type=module -e '
    import { readFileSync } from "node:fs";
    const data = JSON.parse(readFileSync(process.argv[1], "utf8"));
    const artifacts = (data.artifacts || []).filter((a) => !a.expired);
    artifacts.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    if (!artifacts.length) {
      console.error("No unexpired snapshot artifacts found");
      process.exit(1);
    }
    process.stdout.write(artifacts[0].archive_download_url || "");
  ' "$TMP/artifacts.json"
)"

if [[ -z "$ARCHIVE_URL" ]]; then
  echo "Artifact lookup returned no download URL" >&2
  exit 1
fi

echo "Downloading snapshot archive"
curl -fsSL -H "$AUTH_HEADER" -H "$ACCEPT_HEADER" -H "X-GitHub-Api-Version: 2022-11-28" \
  -L "$ARCHIVE_URL" -o "$TMP/snapshot.zip"

if [[ "$(head -c 2 "$TMP/snapshot.zip" || true)" != "PK" ]]; then
  echo "Downloaded artifact is not a zip archive (GitHub auth or artifact lookup likely failed)" >&2
  exit 1
fi

mkdir -p "$ROOT/data" "$TMP/extracted"
if command -v python3 >/dev/null 2>&1; then
  python3 - "$TMP/snapshot.zip" "$TMP/extracted" << 'PY'
import sys, zipfile, pathlib
src, dest = sys.argv[1], pathlib.Path(sys.argv[2])
dest.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(src) as zf:
    zf.extractall(dest)
PY
elif command -v unzip >/dev/null 2>&1; then
  unzip -q "$TMP/snapshot.zip" -d "$TMP/extracted"
else
  echo "python3 or unzip is required to extract the snapshot artifact" >&2
  exit 1
fi

FOUND="$(find "$TMP/extracted" -type f -name 'vehicles.json' | head -n 1 || true)"
if [[ -z "$FOUND" ]]; then
  echo "Downloaded artifact did not contain vehicles.json" >&2
  exit 1
fi

cp "$FOUND" "$ROOT/data/vehicles.json"
node "$ROOT/deploy/worker/validate-snapshot.mjs" "$ROOT/data/vehicles.json"
echo "PaaS snapshot fetch complete"
