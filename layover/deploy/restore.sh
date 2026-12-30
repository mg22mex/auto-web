#!/usr/bin/env bash
# restore.sh            list snapshots, newest first
# restore.sh <file>     restore that snapshot as a new version (the current state is snapshotted first)
set -euo pipefail
exec systemd-run --quiet --pipe --wait --collect --uid=autosell-layover --gid=autosell-layover \
  -p EnvironmentFile=/etc/autosell/layover.env -p WorkingDirectory=/opt/autosell-layover -p UMask=0077 \
  /usr/bin/node api/restore.mjs "$@"
