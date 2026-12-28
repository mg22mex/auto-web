#!/usr/bin/env bash
# Trigger a PaaS rebuild/restart after a fresh snapshot artifact is uploaded.
# Never prints hook URLs or tokens.
#
# Render: set PAAS_DEPLOY_HOOK_URL (service Deploy Hook).
# Railway: set RAILWAY_TOKEN + RAILWAY_SERVICE_ID + RAILWAY_ENVIRONMENT_ID
#          (optional RAILWAY_PROJECT_TOKEN uses the Project-Access-Token header).
# Optional: ALLOW_SKIP_PAAS_DEPLOY=1 for dry-run artifact uploads.

set -euo pipefail
set +x

triggered=0

if [[ -n "${PAAS_DEPLOY_HOOK_URL:-}" ]]; then
  echo "Triggering PaaS deploy hook"
  curl -fsS -X POST --max-time 60 -o /tmp/autosell-paas-hook.out -w "%{http_code}" \
    "$PAAS_DEPLOY_HOOK_URL" > /tmp/autosell-paas-hook.code
  code="$(cat /tmp/autosell-paas-hook.code)"
  rm -f /tmp/autosell-paas-hook.out /tmp/autosell-paas-hook.code
  if [[ "$code" != "200" && "$code" != "201" && "$code" != "202" ]]; then
    echo "Deploy hook returned HTTP ${code}" >&2
    exit 1
  fi
  echo "Deploy hook accepted (HTTP ${code})"
  triggered=1
fi

if [[ -n "${RAILWAY_SERVICE_ID:-}" && -n "${RAILWAY_ENVIRONMENT_ID:-}" ]]; then
  if [[ -z "${RAILWAY_TOKEN:-}" && -z "${RAILWAY_PROJECT_TOKEN:-}" ]]; then
    echo "Railway IDs are set but RAILWAY_TOKEN / RAILWAY_PROJECT_TOKEN is missing" >&2
    exit 1
  fi

  echo "Triggering Railway serviceInstanceRedeploy"
  payload="$(
    RAILWAY_SERVICE_ID="$RAILWAY_SERVICE_ID" RAILWAY_ENVIRONMENT_ID="$RAILWAY_ENVIRONMENT_ID" \
    node --input-type=module -e '
      const query = `mutation($serviceId: String!, $environmentId: String!) {
        serviceInstanceRedeploy(serviceId: $serviceId, environmentId: $environmentId)
      }`;
      process.stdout.write(JSON.stringify({
        query,
        variables: {
          serviceId: process.env.RAILWAY_SERVICE_ID,
          environmentId: process.env.RAILWAY_ENVIRONMENT_ID,
        },
      }));
    '
  )"

  headers=(-H "Content-Type: application/json")
  if [[ -n "${RAILWAY_PROJECT_TOKEN:-}" ]]; then
    headers+=(-H "Project-Access-Token: ${RAILWAY_PROJECT_TOKEN}")
  else
    headers+=(-H "Authorization: Bearer ${RAILWAY_TOKEN}")
  fi

  curl -fsS --max-time 60 -X POST "https://backboard.railway.com/graphql/v2" \
    "${headers[@]}" --data "$payload" -o /tmp/autosell-railway.json

  node --input-type=module -e '
    import { readFileSync } from "node:fs";
    const body = JSON.parse(readFileSync("/tmp/autosell-railway.json", "utf8"));
    if (body.errors?.length) {
      console.error("Railway API returned errors");
      process.exit(1);
    }
    if (body.data?.serviceInstanceRedeploy !== true && body.data?.serviceInstanceRedeploy == null) {
      console.error("Railway redeploy response was empty");
      process.exit(1);
    }
    console.log("Railway redeploy accepted");
  '
  rm -f /tmp/autosell-railway.json
  triggered=1
fi

if [[ "$triggered" -eq 0 ]]; then
  if [[ "${ALLOW_SKIP_PAAS_DEPLOY:-}" == "1" ]]; then
    echo "No PaaS hook configured; artifact uploaded. Trigger a deploy manually."
    exit 0
  fi
  echo "Set PAAS_DEPLOY_HOOK_URL (Render) or Railway redeploy secrets so cacheLife(\"minutes\") refreshes." >&2
  exit 1
fi
