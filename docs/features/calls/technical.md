# Calls: technical

## Pieces

```
 Chrome (host)            Chrome (friend)
     |  live voice + screen    |
     +------> LiveKit <--------+        on the Mac, reached over Tailscale
     |  recording chunks       |
     +------> App server <-----+        on the Mac (Go, private repo)
                  | after the call ends
                  v
             Notes worker               on the Mac (Python, notes/)
```

| Address (through `tailscale serve`) | Goes to |
|---|---|
| `https://<mac>.<tailnet>.ts.net:8443` | app server on `127.0.0.1:8080`: the page and `/api` |
| `wss://<mac>.<tailnet>.ts.net:7443` | LiveKit on `127.0.0.1:7880`: who is in the room, which tracks |
| Tailscale IP, UDP 50000 to 50100 | the actual audio and video, straight to LiveKit |

## LiveKit settings (`livekit/livekit.yaml`, `scripts/livekit.sh`)

- **Keys** go in through the `LIVEKIT_KEYS` environment variable, never
  `--keys`, because anything on the command line is readable by every program
  on the Mac through `ps`.
- **Listens on** `127.0.0.1` (for `tailscale serve`) and the Tailscale IP
  (`--bind`). Never on the home Wi-Fi.
- **TCP backup route is off** (`tcp_port: 0`). It listened on every network
  and `--bind` doesn't cover it. Tailscale always gives a working UDP route.
- **Media candidates** only on `100.64.0.0/10` (`rtc.ips.includes`). Some phone
  hotspots use this range too. Not yet watched during a real call: see
  plans/friend-access step 6.
- One room, at most 2 people. The room closes 30 s after the last person leaves
  (`departure_timeout`), so a page reload doesn't end the call.
- Room events (a room closing) go to `http://127.0.0.1:8080/api/room-events`,
  signed with the same key; the app server checks the signature.

Possible tidy-up, not done: `--bind "$tailscale_ip"` on 7880 is not needed,
since browsers reach LiveKit through `tailscale serve` on 127.0.0.1. Removing it
drops an unencrypted way in from other Tailscale devices.

## Web page (`web/src/`)

SolidJS 1.9 (not 2.0: `@tanstack/solid-query` needs 1.x), Tailwind 4 with
colour tokens in `index.css`, TanStack Query 5, `livekit-client`. Arrow
functions only, `api.model.ts` (what the server sends) kept apart from
`ui.model.ts` (what the page shows), every server answer checked by
`api/parse.ts` before use.

| Folder | Job |
|---|---|
| `api/` | `fetch.ts` (requests, `ApiError`), `parse.ts` (shape checks) |
| `call/` | the live call: `room.ts` (LiveKit), `recorder.ts`, `uploader.ts` + `uploadRules.ts`, `clock.ts` (server time), `CallPanel.tsx` |
| `pages/login/` | login form and its API |
| `pages/home/` | `HomePage.tsx`, `callSession.ts` (the call's state), past calls, disk warning |
| `pages/serverDown/` | shown when `/api/me` fails |
| `components/` | `Button`, `Card`, `ErrorText` |

### The call's state (`pages/home/callSession.ts`)

One place owns the call. States: `idle` (with an error text), `joining`,
`inCall` (with `isRejoining`), `loggingOut`.

- Every action (Join, Rejoin, Leave, Back, Log out) starts a new **attempt**.
  An answer that arrives for an older attempt is dropped. This is what stops a
  slow Rejoin from reopening a call after Back, or a slow Join from starting a
  call during Log out.
- Each call has its own `AbortController`. Aborting it is the only way a call
  ends on purpose; `room.ts` listens for it, stops recording and leaves the
  room.
- A failed Rejoin keeps the "Disconnected" panel with the reason, so Rejoin can
  be tried again.
- Log out stops the call, waits for recorders to finish and uploads to drain
  (Join stays off meanwhile), then logs out. A late `/api/me` answer can't bring
  the home screen back.

### Recording and uploads

- `recorder.ts`: one `MediaRecorder` per published track (mic, screen), 5 s
  chunks. A mic swap (headset plugged in) ends the segment and starts a new one.
  Screen recording pauses when too many chunks are waiting.
- `uploader.ts`: a queue with retries (`uploadRules.ts` decides retry, drop or
  give up). Each segment first sends `PUT .../{segmentId}/start` with the
  server-clock start time, then `PUT .../{segmentId}/{chunkNumber}`.
- The segment id is the server-clock start time in ms: unique, sorts in order,
  no counter to clash after a rejoin.

## Server contract

Routes (all under `/api`, cookie `vexel_session` except where noted):

| Route | Does |
|---|---|
| `GET /health`, `GET /clock` | no cookie |
| `POST /login`, `POST /logout` | no cookie |
| `GET /me` | who you are, disk space; 401 means logged out |
| `POST /join` | `{callId, token, livekitUrl}` |
| `PUT /calls/{callId}/{kind}/{segmentId}/start` | segment start time |
| `PUT /calls/{callId}/{kind}/{segmentId}/{chunkNumber}` | one chunk, max 20 MB |
| `GET /calls`, `GET /calls/{callId}/files/{fileName}` | past calls, downloads |
| `POST /calls/{callId}/notes/retry` | `notes-failed` back to `complete` |
| `POST /room-events` | LiveKit's signed webhook |

Files on disk, per call:

```
<VEXEL_CALLS_DIR>/2026-10-09_2130/
  call.json
  <person>/audio/<segmentId>/start.json, 00001.webm, 00002.webm, ...
  <person>/screen/<segmentId>/...
  work/        joined segments (notes worker)
  out/         <person>.m4a, screen-<person>-<id>.webm, transcript.json
```

`call.json` statuses: `recording` (Go, first join), `complete` (Go, room
closed; late chunks accepted 2 more minutes), `notes-running`, `notes-done`,
`notes-failed` (Python). Both sides write a temp file and rename it, and they
never write the same call at the same time.

## Tests

- Unit (vitest, node environment): `parse`, `uploadRules`, `uploader`,
  `recorder`, `people`, `rows`, `disk`, `login/api`, `callSession` (Back during
  Rejoin, Log out during Join, failed Join and Rejoin). 45 tests.
- Browser runs used Playwright with a test LiveKit (ports 17880, UDP 51000 to
  51100) and the app server on 18080, both on 127.0.0.1, with a fake mic and
  screen. Those scripts are not in the repo yet; an `e2e/` folder is the place
  for them.
