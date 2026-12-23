#!/usr/bin/env bash
# The server puts every push to main live by itself once GitHub's tests pass. This is for not waiting:
#   scripts/deploy.sh               test here, push, and put the current commit live now
#   scripts/deploy.sh --rollback    go back to the version before
#
# The work is done by scripts/server/tekgise-deploy on the server.
# Where the server is stays out of this public repository. Once per computer:
#   git config tekgise.ssh "-J user@jump user@server"
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
target=$(git config tekgise.ssh) || { echo 'Set the server first: git config tekgise.ssh "user@server"'; exit 1; }
read -ra ssh_args <<< "$target"
remote() { ssh -o BatchMode=yes -o ConnectTimeout=10 "${ssh_args[@]}" "/usr/local/sbin/tekgise-deploy $1" < /dev/null; }

if [ "${1:-}" = --rollback ]; then remote rollback; exit; fi

[ -z "$(git status --porcelain)" ] || { echo 'Commit your changes first.'; exit 1; }
npx vitest run --silent
git push -q origin HEAD
remote "now $(git rev-parse HEAD)"
