#!/usr/bin/env bash
# Starts Vexel's app server (the Go code in go-back) on this Mac.
# Reads the VEXEL_ settings from .env. It runs from cmd/vexel/web so go-back's
# shared config finds ../test-env.toml, the same as running it by hand.
set -euo pipefail

repo_dir="$(cd "$(dirname "$0")/.." && pwd)"
env_file="$repo_dir/.env"
server_dir="$HOME/code/golang/cmd/vexel/web"

if [[ ! -f "$env_file" ]]; then
  echo "Missing $env_file. Copy .env.example to .env and fill it in." >&2
  exit 1
fi

if [[ ! -d "$server_dir" ]]; then
  echo "Missing $server_dir. Is go-back checked out at ~/code/golang?" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$env_file"
set +a

# The server checks every setting itself; this only warns about the page, which
# is built separately and is fine to be missing while working on the API.
if [[ -n "${VEXEL_WEB_DIR:-}" && ! -f "$VEXEL_WEB_DIR/index.html" ]]; then
  echo "Note: $VEXEL_WEB_DIR/index.html is missing, so the page won't load. Run npm run build in web/." >&2
fi

cd "$server_dir"
exec go run .
