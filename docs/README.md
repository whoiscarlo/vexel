# Vexel docs: start here

Where the project stands, what is next, and where each plan lives. Read this
first when picking the work back up.

## Where we left off (2026-11-29)

**On hold** until the second person installs Tailscale. Nothing is broken; the
host side is ready and waiting.

| Part | State |
|---|---|
| Calls: web page, Go server, LiveKit, HTTPS | ✅ working. Two-browser test passes 28 of 28; a real 16 minute call was made on 2026-10-23 |
| Web page | ✅ rewritten in SolidJS, Tailwind and TanStack Query (commit `9095e45`), reviewed, all findings fixed |
| LiveKit security | ✅ secret kept off the command line, listens only on the Mac and Tailscale, TCP backup port off (`aa103b5`, `b523184`). The key and secret were replaced on 2026-11-29 |
| Second person joining | ⏸ waiting for them to install Tailscale. Plan: [plans/friend-access](plans/friend-access/--%20overview.md) |
| Notes worker | 🟡 3 of 7 steps done. Next: summary and the note. Plan: [plans/notes-worker](plans/notes-worker/--%20overview.md) |
| Channels (links, images, text on Cloudflare) | 📝 planned, no code, 3 open questions. Plan: [plans/channels](plans/channels/--%20overview.md) |

## What to do next, in order

1. **When the friend has Tailscale:** share the Mac with them and run the first
   real two-person call. Steps: [plans/friend-access](plans/friend-access/--%20overview.md).
   During that call, check the audio ports (step 6 there).
2. **Notes step 4:** `summarise.py` and `note.py`. Details:
   [01 summary and note - NEXT](plans/notes-worker/01%20summary%20and%20note%20-%20NEXT.md).
   Two real calls are already waiting for notes.
3. **Channels:** answer its 3 open questions, then build it.

## Restarting everything

```
scripts/livekit.sh      # LiveKit on 127.0.0.1:7880 and the Tailscale address
scripts/server.sh       # the Go app server on 127.0.0.1:8080
```

Both read `.env`. When run in the background, their logs go to
`~/Library/Logs/vexel/livekit.log` and `server.log`. `tailscale serve` keeps
its two forwards (8443 to the page, 7443 to LiveKit) across restarts.

Tests: `cd web && npm test && npm run lint && npx tsc --noEmit` (45 tests) and
`cd notes && uv run pytest` (15 tests).

## Map of these docs

| Doc | What it holds |
|---|---|
| [goals.md](goals.md) | What Vexel is for and the milestones, with what is ticked |
| [features/calls/overview.md](features/calls/overview.md) | The call feature in plain words: what each person sees |
| [features/calls/technical.md](features/calls/technical.md) | Files, the call state machine, LiveKit settings, the server contract |
| [plans/friend-access](plans/friend-access/--%20overview.md) | Getting the second person in over Tailscale |
| [plans/notes-worker](plans/notes-worker/--%20overview.md) | Turning a finished call into an Obsidian note |
| [plans/channels](plans/channels/--%20overview.md) | Shared channels for links, images and text |

## Not in this repo

- **The Go app server** lives in a separate private monorepo (`pkg/vexel`,
  `rest/vexel`, `cmd/vexel`). `scripts/server.sh` runs it.
- **Private notes** (the real Tailscale address, people's names, the
  passphrase) live in the owner's Obsidian vault, never here.
