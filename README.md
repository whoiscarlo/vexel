# Vexel

A private voice room for two people. You talk and share screens in Chrome, and every call is recorded on one Mac. Afterwards it becomes an Obsidian note with a summary, key points, decisions, to-dos, open questions, and the full "who said what" transcript.

Everything runs on that Mac. Transcription (Whisper) and summaries (Gemma) run offline, so no audio or text goes to an AI company.

> **Status:** work in progress, on hold until the second person is set up on Tailscale.
> - **Working, tested with two browsers:** the call, recording, uploads, and past calls with downloads.
> - **Half built:** the notes worker. Chunks become audio files and a transcript, but the summary and the note aren't written yet.

## How it fits together

```
 You (Chrome)            Friend (Chrome)
     |  live voice + screen    |
     +------> LiveKit <--------+        the Mac, over Tailscale
     |  recording chunks       |
     +------> App server <-----+        the Mac (Go)
                  | after the call ends
                  v
             Notes worker               the Mac (Python)
          Whisper -> Gemma -> Obsidian
```

- **LiveKit** carries the live call. It's the ready-made open-source server, from `brew install livekit`.
- **Each browser records itself** and uploads 5-second chunks, so a crash loses at most 5 seconds. Each person gets their own track, which is how the transcript knows who said what.
- **Tailscale** keeps the site private: only computers on your Tailscale network can reach it. `tailscale serve` gives the Mac a real HTTPS certificate, which Chrome needs before it allows the microphone.

## What's in this repo

| Folder | What |
|---|---|
| `web/` | The page: login, the call, mute, screen share, recording, uploads, past calls. SolidJS, Tailwind, TanStack Query, Vite, `livekit-client` |
| `notes/` | The notes worker: chunks to audio, Whisper transcript, merge (in progress: Gemma summary, Obsidian note). Python 3.12, `uv` |
| `livekit/` | LiveKit server config |
| `scripts/` | `livekit.sh` and `server.sh` start the two servers |
| `docs/` | Where the project stands and the plans for what's next. Start with `docs/README.md` |

**Not in this repo:** the Go app server, which handles login, join tokens, saving chunks and the call lifecycle. It lives in a separate private monorepo and is started by `scripts/server.sh`. Without it, the page has nothing to talk to.

## Secrets you need

Put these in `.env` (copy `.env.example`). `.env` is gitignored, so never commit it.

| Name | Secret? | What it is | How to make it |
|---|---|---|---|
| `VEXEL_PASSPHRASE` | **yes** | The shared passphrase both people type on the login page. The server refuses to start without it | Any long phrase. Send it to your friend separately, not in the same message as the link |
| `VEXEL_LIVEKIT_API_KEY` | **yes** | LiveKit's API key. The app server uses it to sign join tokens, and LiveKit uses it to sign webhook events | Any random string, for example `vexel` plus 8 random characters |
| `VEXEL_LIVEKIT_API_SECRET` | **yes** | The secret that goes with that key. 32+ characters | `openssl rand -base64 36` |
| `VEXEL_LIVEKIT_URL` | no | Where browsers reach LiveKit: `wss://<your-mac>.<your-tailnet>.ts.net:7443` | See "HTTPS" below |
| `VEXEL_PEOPLE` | no | The two people allowed in, as `id:Display Name,id:Display Name`. Ids are lowercase letters and digits | |
| `VEXEL_CALLS_DIR` | no | Where recordings and each call's `call.json` go. A full path, not inside `VEXEL_WEB_DIR` | |
| `VEXEL_WEB_DIR` | no | The built page (`web/dist`) | |
| `VEXEL_VAULT_CALLS_DIR` | no | The Obsidian folder the notes go into | |
| `VEXEL_GEMMA_MODEL` | no, optional | The summary model. Defaults to `gemma4:12b` | |
| `VEXEL_LISTEN_ADDRESS` | no, optional | The app server's address. Defaults to `127.0.0.1:8080`, and it must stay on the Mac | |

If a secret ever leaks, replace it in `.env` and restart both servers.

## Install

```
brew install livekit ollama ffmpeg uv node go
brew services start ollama
ollama pull gemma4:12b
```

Download the Whisper model once (`mlx-community/whisper-large-v3-turbo`, about 1.6 GB). The worker itself runs offline only (`HF_HUB_OFFLINE=1`), so it won't download anything on its own:

```
cd notes && uv sync
HF_HUB_OFFLINE=0 uv run python -c "from huggingface_hub import snapshot_download; snapshot_download('mlx-community/whisper-large-v3-turbo')"
```

Whisper runs on MLX, so it needs an Apple Silicon Mac.

## HTTPS with Tailscale

Chrome only allows the microphone on HTTPS pages. On the Mac:

```
tailscale serve --bg --https=8443 http://127.0.0.1:8080   # the page and /api
tailscale serve --bg --https=7443 http://127.0.0.1:7880   # LiveKit
```

Then share the Mac with your friend: in the Tailscale admin page, open Machines, find the Mac, and choose Share. They install Tailscale, accept, and open `https://<your-mac>.<your-tailnet>.ts.net:8443`.

The live audio goes straight to LiveKit on the Mac's Tailscale address, on UDP 50000 to 50100. LiveKit listens only on the Mac itself and on Tailscale, never on the home Wi-Fi, and its TCP backup route (7881) is turned off. If the call connects but nobody hears anything, the macOS firewall is blocking `livekit-server`.

## Run

```
cp .env.example .env               # fill it in
(cd web && npm install && npm run build)
scripts/livekit.sh                 # LiveKit on :7880
scripts/server.sh                  # app server on :8080
```

## Tests

```
cd notes && uv run pytest          # 15 tests; one runs the real Whisper model (about 5 s)
cd web && npm test && npm run lint && npx tsc --noEmit   # 45 tests
```
