#!/usr/bin/env bash
# Runs the Linux Supabase CLI inside WSL. Called by scripts/supabase.mjs on Windows without Docker.
# The CLI is kept in ~/.cache/buildify. Its database lives in ~/.supabase, because Postgres
# cannot keep its files on the Windows drive.
set -euo pipefail

VERSION="3.8.0"
SHA512="Q2D/0aJbegBa2KYcF683AocbbUX+B3idCBY+ptFdpCM8QMoU7v57iIBJJwWoU2ntYI5bu3TAsS1I5OSX2Yu77Q=="

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cache="$HOME/.cache/buildify/supabase-cli-$VERSION"
cli="$cache/package/bin/supabase"

if [ ! -x "$cli" ]; then
  echo "Downloading the Supabase CLI $VERSION (about 55 MB)..."
  mkdir -p "$cache"
  curl -fsSL -o "$cache/cli.tgz" \
    "https://registry.npmjs.org/@supabase/cli-linux-x64/-/cli-linux-x64-$VERSION.tgz"
  actual="$(openssl dgst -sha512 -binary "$cache/cli.tgz" | base64 -w0)"
  if [ "$actual" != "$SHA512" ]; then
    rm -f "$cache/cli.tgz"
    echo "The download did not match its published checksum, so it was deleted. Try again." >&2
    exit 1
  fi
  tar xzf "$cache/cli.tgz" -C "$cache"
fi

export SUPABASE_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1
cd "$root"
exec "$cli" "$@" < /dev/null
