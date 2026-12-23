#!/usr/bin/env bash
# Puts the current commit on the server:  scripts/deploy.sh
# Goes back to the version before:         scripts/deploy.sh --rollback
#
# Tests first, builds beside the live site, swaps, and swaps back by itself when the new version does not answer.
# Where the server is stays out of this public repository. Once per computer:
#   git config tekgise.ssh "-J user@jump user@server"
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
target=$(git config tekgise.ssh) || { echo 'Set the server first: git config tekgise.ssh "user@server"'; exit 1; }
read -ra ssh_args <<< "$target"
remote() { ssh -o BatchMode=yes -o ConnectTimeout=10 "${ssh_args[@]}" "$(printf 'bash -c %q' "$1")"; }

# Shared by both directions; runs on the server. The site's data (/opt/tekgise/data) is never touched.
common='
set -euo pipefail
export PATH=$PATH:/usr/local/bin CI=1
parts=".output app core public scripts server test nuxt.config.ts package.json pnpm-lock.yaml .version"
answers() {
  for i in $(seq 20); do
    sleep 1
    curl -fs -m 5 -o /dev/null http://127.0.0.1:3000/ && curl -fs -m 5 http://127.0.0.1:3000/api/status | grep -q "\"events\":[1-9]" && return
  done
  return 1
}
# put FROM: make the parts in FROM the live ones and restart. The old ones are moved aside first, so the swap is quick.
put() {
  rm -rf /opt/tekgise/.incoming /opt/tekgise/.outgoing
  mkdir /opt/tekgise/.incoming /opt/tekgise/.outgoing
  for p in $parts; do [ ! -e "$1/$p" ] || cp -a "$1/$p" /opt/tekgise/.incoming/; done
  for p in $parts; do
    [ -e "/opt/tekgise/.incoming/$p" ] || continue
    [ ! -e "/opt/tekgise/$p" ] || mv "/opt/tekgise/$p" /opt/tekgise/.outgoing/
    mv "/opt/tekgise/.incoming/$p" "/opt/tekgise/$p"
  done
  systemctl restart tekgise
  rm -rf /opt/tekgise/.incoming /opt/tekgise/.outgoing
}
libraries() { (cd /opt/tekgise && pnpm install --frozen-lockfile > /tmp/tekgise-install.log 2>&1) || echo "warning: pnpm install failed in /opt/tekgise; the command-line tools may not work"; }
'

if [ "${1:-}" = --rollback ]; then
  remote "$common"'
    from=$(ls -dt /opt/tekgise-rollback-* 2>/dev/null | head -1)
    [ -n "$from" ] || { echo "nothing to go back to"; exit 1; }
    echo "$(cat /opt/tekgise/.version) -> $(cat "$from/.version")"
    put "$from"; libraries
    answers && echo "back on $(cat /opt/tekgise/.version)" || { echo "it does not answer: journalctl -u tekgise"; exit 1; }' < /dev/null
  exit
fi

[ -z "$(git status --porcelain)" ] || { echo 'Commit your changes first.'; exit 1; }
version=$(git rev-parse --short HEAD)
npx vitest run --silent
git push -q origin HEAD
git archive --format=tar.gz HEAD | remote "$common version=$version"'
  old=$(cat /opt/tekgise/.version)
  [ "$old" != "$version" ] || { cat > /dev/null; echo "$version is already live"; exit; }
  # Built from nothing in its own folder: if this fails, the live site has not been touched.
  rm -rf /opt/tekgise-next; mkdir /opt/tekgise-next; cd /opt/tekgise-next
  tar xz --no-same-owner
  (pnpm install --frozen-lockfile && pnpm build) > /tmp/tekgise-build.log 2>&1 || { tail -30 /tmp/tekgise-build.log; echo "BUILD FAILED; the site still runs $old"; exit 1; }
  echo "$version" > .version

  back="/opt/tekgise-rollback-${old:?}"
  rm -rf "/opt/tekgise-rollback-${old:?}"; mkdir "$back"
  for p in $parts; do [ ! -e "/opt/tekgise/$p" ] || cp -a "/opt/tekgise/$p" "$back/"; done
  put /opt/tekgise-next
  if ! answers; then
    journalctl -u tekgise -n 20 --no-pager -o cat
    put "$back"
    answers && echo "$version DOES NOT ANSWER; back on $old" || echo "$version DOES NOT ANSWER, and neither does $old"
    exit 1
  fi
  libraries
  rm -rf /opt/tekgise-next
  # Two versions to go back to are enough.
  ls -t /opt | grep "^tekgise-rollback-" | tail -n +3 | while read -r name; do rm -rf "/opt/tekgise-rollback-${name#tekgise-rollback-}"; done
  echo "$old -> $version is live"'
