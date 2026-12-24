#!/usr/bin/env bash
# data/nts between runs: encrypted, as the one commit on the `state` branch.
# It holds every favourite and every lookup, and this repository is public.
#
#   npm run nts:state pull     the branch → data/nts
#   npm run nts:state push     data/nts → the branch
#
# NTS_STATE_KEY comes from the environment, or from .env on a laptop.
set -euo pipefail
cd "$(dirname "$0")/.."
key=${NTS_STATE_KEY:-$(sed -n 's/^NTS_STATE_KEY=//p' .env)}
[ -n "$key" ] || { echo "NTS_STATE_KEY is not set" >&2; exit 1; }
crypt() { openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -pass fd:3 "$@" 3<<<"$key"; }

case "${1:-}" in
  pull)
    git fetch -q origin state
    mkdir -p data
    git cat-file blob FETCH_HEAD:nts.tgz.enc | crypt -d | tar xz -C data
    ;;
  push)
    blob=$(tar cz -C data nts/episodes.json nts/spotify.json nts/found.json nts/review.md |
      crypt | git hash-object -w --stdin)
    tree=$(printf '100644 blob %s\tnts.tgz.enc\n' "$blob" | git mktree)
    # No parent: yesterday's copy is of no use, and history would only grow.
    git push -qf origin "$(git commit-tree "$tree" -m 'NTS state'):refs/heads/state"
    ;;
  *) echo "usage: state.sh pull|push" >&2; exit 1 ;;
esac
