#!/bin/sh
# Downloads the pinned model files into $1 (default ./models) and verifies their SHA-256.
# With --lock, records the hashes of a first download in models.lock instead of verifying.
set -eu
DEST="${1:-./models}"
LOCK_MODE="${2:-}"
REPO="protectai/deberta-v3-base-prompt-injection-v2"
HERE="$(cd "$(dirname "$0")" && pwd)"
grep -v '^#' "$HERE/models.lock" | while read -r path rev src sha; do
  [ -n "$path" ] || continue
  mkdir -p "$DEST/$(dirname "$path")"
  if [ ! -f "$DEST/$path" ]; then
    curl -fsSL --retry 3 -o "$DEST/$path" "https://huggingface.co/$REPO/resolve/$rev/$src"
  fi
  actual="$(sha256sum "$DEST/$path" | cut -d' ' -f1)"
  if [ "$LOCK_MODE" = "--lock" ]; then
    sed -i "s|^\($path .* \)$sha\$|\1$actual|" "$HERE/models.lock"
    echo "locked $path $actual"
  elif [ "$actual" != "$sha" ]; then
    echo "hash mismatch for $path: expected $sha, got $actual" >&2
    exit 1
  else
    echo "verified $path"
  fi
done
