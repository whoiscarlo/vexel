# Friend access: getting the second person in

**Status: ⏸ waiting for the friend to install Tailscale.**

## Open questions

- [x] **Share just the Mac with their Tailscale account** (they see one machine
  and nothing else). ✅ 2026-10-09
- [ ] If they won't install Tailscale: Cloudflare Tunnel for the page plus
  LiveKit Cloud for voice. Not planned in detail, not started.

## What you can do now

Everything on the host side is done: `tailscale serve` forwards 8443 (page) and
7443 (LiveKit), `.env` has `VEXEL_LIVEKIT_URL`, both servers run.

## Steps

| # | Step | Who | Status |
|---|---|---|---|
| 1 | Serve the page on 8443 and LiveKit on 7443 | host | ✅ 2026-10-12 |
| 2 | `VEXEL_LIVEKIT_URL=wss://<mac>.<tailnet>.ts.net:7443` in `.env` | host | ✅ 2026-10-12 |
| 3 | Friend installs Tailscale; host shares the Mac with them | both | ⬜ |
| 4 | Let LiveKit through the macOS firewall | host, only if step 5 has no audio | ⏸ |
| 5 | Friend opens the link and makes a real call | both | ⬜ |
| 6 | During that call, check LiveKit's UDP ports show only the Tailscale address | Claude | ⬜ |

### Step 1 commands (done)

```
tailscale serve --bg --https=8443 http://127.0.0.1:8080
tailscale serve --bg --https=7443 http://127.0.0.1:7880
```

Remove them with `tailscale serve --https=8443 off` (and 7443). Never
`tailscale serve reset`: port 443 serves another app on the same Mac.

### Step 3: sharing

1. The friend installs Tailscale and signs in with their own account.
2. The host opens https://login.tailscale.com/admin/machines, picks the Mac,
   **Share**, and sends the link.
3. The friend accepts; the Mac appears in their Tailscale.

### Step 4: firewall, only if needed

A test showed LiveKit reachable without a firewall rule, but both ends were on
the same Mac. If the friend's call connects and nobody hears anything, run in
Terminal.app (sudo needs a password). The first line gives LiveKit a full
signature so macOS keeps the rule; the version in the path changes with each
Homebrew upgrade:

```
sudo codesign --force --sign - /opt/homebrew/Cellar/livekit/1.13.9/bin/livekit-server
sudo /usr/libexec/ApplicationFirewall/socketfilterfw --add /opt/homebrew/Cellar/livekit/1.13.9/bin/livekit-server
sudo /usr/libexec/ApplicationFirewall/socketfilterfw --unblockapp /opt/homebrew/Cellar/livekit/1.13.9/bin/livekit-server
```

### Step 6: the port check

While the call is live:

```
lsof -nP -a -p "$(pgrep -x livekit-server)" -i
```

Every UDP line should show the Tailscale address (`100.x.y.z`), none the Wi-Fi
address. TCP should show only `127.0.0.1:7880` and the Tailscale IP on 7880.

## Try it

From the friend's computer: `curl -s https://<mac>.<tailnet>.ts.net:8443/api/health`
should print `{"ok":true}`. Then they open the link in Chrome and log in.

## Real call checklist

- [ ] The friend logs in from their own computer
- [ ] Both hear each other, the Recording light is on for both
- [ ] Each person shares a screen once
- [ ] One person closes the tab mid-call and rejoins
- [ ] After leaving, the note appears within a few minutes (needs the notes worker)
- [ ] Transcript names are right and the summary matches what was said
- [ ] The friend can download the audio, video and note from past calls
