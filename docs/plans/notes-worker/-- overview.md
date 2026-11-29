# Notes worker: overview

**Status: 3 of 7 steps done. Next: step 4.**

Waits for calls marked `complete`, turns each person's chunks into audio,
transcribes each person with Whisper on the Mac, merges both into one "who said
what" transcript, asks Gemma (through Ollama) for a summary, and writes the
note into the Obsidian folder `VEXEL_VAULT_CALLS_DIR`.

`notes/src/notes/`, Python 3.12, `uv`.

## Open questions

- [x] **The summary holds:** summary, key points, decisions, to-dos with who
  owns them, and open questions not answered in the call. ✅ 2026-10-09
- [x] **Keep the raw chunks** after the note is written (about 60 MB per hour of
  audio; the note can be rebuilt). ✅ 2026-10-09

## Steps

| # | Step | Files | Status |
|---|---|---|---|
| 1 | Settings and `call.json` | `config.py`, `callfile.py` | ✅ 2026-10-23 |
| 2 | Chunks to playable files | `media.py` | ✅ 2026-10-23 |
| 3 | Transcribe and merge | `transcribe.py`, `merge.py` | ✅ 2026-10-23 |
| 4 | Summary and the note | `summarise.py`, `note.py` | 👉 [NEXT](01%20summary%20and%20note%20-%20NEXT.md) |
| 5 | The worker loop and its script | `worker.py`, `scripts/notes.sh` | ⬜ |
| 6 | Tests with `say` voice clips | `tests/` | ⬜ |
| 7 | Review | | ⬜ |

## What you can do now

`uv run pytest` in `notes/` (15 tests, one runs the real Whisper model in about
5 s). Steps 1 to 3 can be run by hand on a copy of a call folder to get
`out/<person>.m4a` and `out/transcript.json`.

Two real calls are `complete` and waiting for notes. They are one-person calls,
so they will be the first notes once step 5 runs.

## As built (steps 1 to 3)

- **Whisper is offline only.** `notes/__init__.py` sets `HF_HUB_OFFLINE=1`, so
  loading the model never asks huggingface.co for updates. Download the model
  once by hand (see the repo README).
- **Whisper settings:** `mlx_whisper`, model
  `mlx-community/whisper-large-v3-turbo`, `language="en"`,
  `condition_on_previous_text=False` (stops one misheard line repeating
  through the rest of the call).
- **Silence filter:** a segment that is likely silence (`no_speech_prob` over
  0.6) and low confidence (`avg_logprob` under -1.0) is dropped. That removes
  made-up lines like "Thank you." on quiet stretches.
- **Joined segments go in `<call>/work/`**, finished files in `out/`, because
  the page offers `out/` for download.
- **Placing segments:** each person's `out/<person>.m4a` puts every segment at
  its start time (ffmpeg `adelay`, then `amix normalize=0`), silence between, so
  it plays in step with the call.
- A segment with no `start.json` or no chunk 1 is skipped and logged instead of
  failing the call. A gap in chunk numbers stops that segment there (later
  chunks have no header).
- `merge.py` sorts both people's lines by time, joins the same speaker's lines
  less than 2 s apart, and writes `out/transcript.json` as
  `{person, startSeconds, endSeconds, text}`.

Checked on a copy of the real 16 minute call: 57 s to transcribe, 188 Whisper
pieces joined into 38 turns, 947 words, no repeated filler, the rejoin segment
placed 961 s in.

## Decisions for steps 4 to 5

- Polls every 10 s for `status: complete` older than 2 minutes (late chunks).
  One call at a time, oldest first.
- Any exception sets `notes-failed` with the message; recordings are never
  touched. "Retry notes" on the page sets it back to `complete`.
- Long calls: cut the transcript into about 20 minute parts, summarise each,
  then summarise the summaries.
- The note's file name is the call's local time: `2026-10-09 2130.md`.

## Steps 5 and 6 in short

- `worker.py`: `run_once(now) -> bool`, `handle_call(call_dir)`, `main()`
  (loop: `run_once`, sleep `POLL_SECONDS`; `--once` runs one pass).
  Order inside `handle_call`: `save_status(notes-running)`, `build_call_media`,
  `get_person_lines` per person, `get_merged_lines`, `get_summary`,
  `save_note`, `save_status(notes-done, note_path)`.
- `scripts/notes.sh`: loads `.env`, runs `uv run --project notes notes`.
- Tests: `say -o clip.aiff "the blue whale is the largest animal"` makes known
  speech; ffmpeg turns it into WebM split into chunk files like a browser makes.
  Add `test_note.py` (every heading, to-dos as checkboxes) and a worker test
  (a `complete` call ends `notes-done`; a broken one ends `notes-failed`).
