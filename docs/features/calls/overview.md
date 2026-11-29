# Calls: overview

## What it does

Two people open the same private link, log in with their name and a shared
passphrase, and press Join. They hear each other, can mute, and can share a
screen. Both of them are recorded the whole time, each in their own browser,
and the recordings land on the host's Mac.

## For whom

Exactly two people, named in `VEXEL_PEOPLE`. Nobody else can reach the page:
it is only served over Tailscale.

## What each person sees

| Screen | What is on it |
|---|---|
| Login | Name, passphrase, and a notice that calls are recorded |
| Home | Join, the past calls list, a warning when the Mac's disk is low |
| In a call | Who is here (a green border while someone speaks), Mute, Share screen, Leave, a red "Recording" light, how many chunks are still uploading |
| Connection lost | "reconnecting…" while LiveKit retries, then "Disconnected" with Rejoin and Back |
| Past calls | Each call's status, length, download links, and "Retry notes" when notes failed |
| Server down | A message instead of a blank page when the app server can't be reached |

## Why it is built this way

- **Each browser records itself** and uploads 5 second chunks, so a crash loses
  at most 5 seconds, and each person's track is separate. That is how the
  transcript knows who said what.
- **The recording keeps the muted mic**, as silence, so both recordings stay in
  step.
- **Uploads retry** when the server is briefly down, and the page warns before
  closing while chunks are still waiting.
- **Rejoin asks the server again**, so if the call ended while someone was gone,
  Rejoin starts a new one instead of failing.

## Tested

- Two headless Chrome windows on one Mac: 28 of 28 checks (login, call, mute,
  speaking border, screen share, recording, leave, logout waiting on uploads).
- A network drop: LiveKit killed mid-call, "Disconnected" after 49 s, Rejoin
  back in the same call folder, recording again: 10 of 10 checks.
- One real 16 minute call (2026-10-23), one person.
