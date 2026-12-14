#!/bin/sh
# Lets wrangler build and push container images with rootless Podman instead of Docker.
# Three differences are bridged, none changing what is built or pushed:
# - Podman 4.x has no --provenance flag; wrangler passes --provenance=false, so it is dropped.
# - Wrangler pipes the Dockerfile on stdin (-f -), which Podman cannot open when stdin is a
#   socket, so it is copied to a temporary file first.
# - Podman compresses layers while pushing, so the digest it keeps locally differs from the one
#   the registry received. On push the real digest is recorded (--digestfile), and when wrangler
#   later asks for the image's RepoDigests it gets that digest.
# Usage: WRANGLER_DOCKER_BIN="$PWD/scripts/podman-as-docker.sh" pnpm -C apps/hardened run deploy
set -u
state="${XDG_RUNTIME_DIR:-/tmp}/podman-as-docker"
mkdir -p "$state"
key() { printf '%s' "$1" | sha256sum | cut -c1-32; }
repo_of() { printf '%s' "${1%@*}" | sed -E 's#(:[^/:]+)$##'; }

# push: record the digest the registry actually received.
if [ "${1:-}" = "push" ] && [ $# -eq 2 ]; then
  podman push --digestfile "$state/$(key "$2")" "$2" || exit $?
  exit 0
fi

# inspect of RepoDigests for an image we pushed: answer with the recorded digest.
if [ "${1:-}" = "image" ] && [ "${2:-}" = "inspect" ] || [ "${1:-}" = "inspect" ]; then
  fmt=""; img=""
  for a do
    case "$a" in *RepoDigests*) fmt="$a";; esac
    [ -f "$state/$(key "$a")" ] && img="$a"
  done
  if [ -n "$fmt" ] && [ -n "$img" ]; then
    printf '["%s@%s"]\n' "$(repo_of "$img")" "$(cat "$state/$(key "$img")")"
    exit 0
  fi
fi

tmp=""
cleanup() { [ -n "$tmp" ] && rm -f "$tmp"; }
trap cleanup EXIT
prev=""
for a do
  shift
  if [ "$a" = "--provenance=false" ]; then prev="$a"; continue; fi
  if { [ "$prev" = "-f" ] || [ "$prev" = "--file" ]; } && [ "$a" = "-" ]; then
    tmp="$(mktemp)"; cat > "$tmp"; a="$tmp"
  fi
  if [ "$a" = "--file=-" ]; then tmp="$(mktemp)"; cat > "$tmp"; a="--file=$tmp"; fi
  set -- "$@" "$a"
  prev="$a"
done
podman "$@"
