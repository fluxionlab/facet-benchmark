#!/usr/bin/env bash
# Fetch fluxionlab/facet and fluxionlab/delta at the pinned commits.
# Neither is published on mooncakes.io yet, so the bench consumes them as
# local MoonBit workspace members (see frameworks/facet/moon.work).
#
#   bash scripts/setup-facet.sh            # use the commits pinned in versions.json
#   FACET_REF=main DELTA_REF=main bash scripts/setup-facet.sh   # track latest main
set -euo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
pin() { node -e "process.stdout.write(require('$ROOT/versions.json').$1.commit)"; }
FACET_REF=${FACET_REF:-$(pin facet)}
DELTA_REF=${DELTA_REF:-$(pin delta)}

fetch() { # name url ref
  local dir="$ROOT/vendor/$1"
  if [[ ! -d "$dir/.git" ]]; then
    git clone --quiet "$2" "$dir"
  fi
  git -C "$dir" fetch --quiet origin
  git -C "$dir" checkout --quiet --detach "$3" 2>/dev/null || git -C "$dir" checkout --quiet --detach "origin/$3"
  echo "$1 @ $(git -C "$dir" rev-parse --short HEAD) ($(git -C "$dir" log -1 --format=%cs))"
}
fetch facet https://github.com/fluxionlab/facet.git "$FACET_REF"
fetch delta https://github.com/fluxionlab/delta.git "$DELTA_REF"

# facet@main does not compile against delta@main yet: delta made
# ReorderInfo.moves private (accessor `moves()`), facet still reads the field.
# Apply the one-line compatibility patch when it is still needed.
# (facet's own 620 unit tests and 4,267 headless-Chromium assertions pass with it.)
PATCH="$ROOT/patches/facet-delta-main-compat.patch"
if git -C "$ROOT/vendor/facet" apply --check "$PATCH" 2>/dev/null; then
  git -C "$ROOT/vendor/facet" apply "$PATCH"
  echo "applied patches/facet-delta-main-compat.patch"
elif git -C "$ROOT/vendor/facet" apply --reverse --check "$PATCH" 2>/dev/null; then
  echo "compat patch already applied"
else
  echo "compat patch not needed (upstream changed)"
fi
