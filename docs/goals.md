# Goals

Vexel is a private voice room for two people. They talk and share screens in
Chrome, every call is recorded on one Mac, and afterwards each call becomes an
Obsidian note: summary, key points, decisions, to-dos, open questions and the
full "who said what" transcript.

Everything runs on that Mac. Transcription (Whisper) and summaries (Gemma) run
offline, so no audio or text goes to an AI company. The one planned exception is
Channels, which lives on Cloudflare and only holds what people post there.

## Milestone 1: Calls on one Mac

- [x] Login, join, mute, screen share, rejoin (2026-10-12)
- [x] Each browser records itself and uploads 5 second chunks (2026-10-12)
- [x] Past calls with downloads and "Retry notes" (2026-10-12)
- [x] HTTPS through `tailscale serve` (2026-10-12)
- [x] Web page rewritten in SolidJS, Tailwind, TanStack Query (2026-11-29)
- [x] LiveKit kept off the home network, secret off the command line (2026-11-29)

## Milestone 2: The second person joins

- [ ] Friend installs Tailscale and the Mac is shared with them (10 min, both people)
- [ ] First real two-person call, with the checklist in plans/friend-access (30 min)
- [ ] Audio ports confirmed to show only the Tailscale address (5 min, during that call)

## Milestone 3: Notes after every call

- [x] Settings and `call.json` (2026-10-23)
- [x] Chunks to playable files (2026-10-23)
- [x] Transcribe and merge (2026-10-23)
- [ ] Summary and the note (2 to 3 h, notes)
- [ ] The worker loop and `scripts/notes.sh` (1 to 2 h, notes)
- [ ] Tests with `say` voice clips (1 h, notes)
- [ ] Review (30 min)

## Milestone 4: Channels

- [ ] Answer the 3 open questions (5 min, owner)
- [ ] Cloudflare setup: wrangler login and Access (10 min, owner)
- [ ] Worker, D1 tables, R2 images, search (about 3 h, channels)
- [ ] The page and tests (2 h, channels)
- [ ] Deploy, and a "Channels" link on the Vexel home page (30 min)
