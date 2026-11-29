#!/usr/bin/env bash
# Starts the LiveKit server for Vexel on this Mac.
# Reads VEXEL_LIVEKIT_API_KEY and VEXEL_LIVEKIT_API_SECRET from .env and advertises the
# Mac's Tailscale address so the friend's browser can send audio to it.
# Room events (a room closing) are sent to the app server, signed with the same key.
set -euo pipefail

repo_dir="$(cd "$(dirname "$0")/.." && pwd)"
env_file="$repo_dir/.env"

if [[ ! -f "$env_file" ]]; then
  echo "Missing $env_file. Copy .env.example to .env and fill it in." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$env_file"
set +a

if [[ -z "${VEXEL_LIVEKIT_API_KEY:-}" || -z "${VEXEL_LIVEKIT_API_SECRET:-}" ]]; then
  echo "VEXEL_LIVEKIT_API_KEY and VEXEL_LIVEKIT_API_SECRET must be set in .env" >&2
  exit 1
fi

tailscale_ip="$(tailscale ip -4 | head -1)"
if [[ -z "$tailscale_ip" ]]; then
  echo "Tailscale has no address. Is Tailscale running?" >&2
  exit 1
fi

# The keys go in through the environment, not --keys: anything on the command
# line can be read by every program on the Mac through ps.
export LIVEKIT_KEYS="$VEXEL_LIVEKIT_API_KEY: $VEXEL_LIVEKIT_API_SECRET"

# Listen only on this Mac (for tailscale serve) and on Tailscale, never on the
# home Wi-Fi or any other network.
exec livekit-server \
  --config "$repo_dir/livekit/livekit.yaml" \
  --webhook.api_key "$VEXEL_LIVEKIT_API_KEY" \
  --bind 127.0.0.1 \
  --bind "$tailscale_ip" \
  --node-ip "$tailscale_ip"
