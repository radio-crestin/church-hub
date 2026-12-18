# Mixing from a phone, and the phone line check

How a phone takes part in Mixing: it mixes through Church Hub's own phone access, and it plays test signals from a link for the phone line check. The workspace's phone layout is in [design/mixing.md](design/mixing.md#phones).

## Mixing from a phone

A phone mixes through the Church Hub computer the way it does everything else:
- **Pairing**: Settings › Phones gives a QR code that signs the phone in to an account ([mobile-apps.md](mobile-apps.md)). Its rights are that account's: `mixing.view` to watch, `mixing.control` to move faders and mute, `mixing.setup` for the console and the preacher's channel.
- **On the church Wi-Fi**: the phone's browser (or the phone app) opens the computer's LAN address, `http://<computer>:<port>/mixing`.
- **From anywhere**: Settings › Phones › remote access, over WebRTC ([mobile-apps.md](mobile-apps.md)).

On a phone the workspace shows compact strips, the views as a row of tabs and panes as sheets; every control is at least 44 px (`pointer-coarse:` sizes in the strip, the control bar and the follow bar). Setup › Devices › Phones and tablets links to the pairing and to the line check.

Neither a native mixing app nor a separate remote server is needed: the PWA and the phone app already reach the computer, on the LAN and remotely, with Church Hub's accounts and permissions.

## The phone line check

Someone walks the stage with a phone that plays a test signal into each mic; Church Hub listens on that mic's channel and tells them on the phone how it sounds. An agent runs it with the `phone-line-check` playbook; the operator runs it from Mixing › Rooms › Phone line check.

```
 desk / agent                    Church Hub computer                     phone (no sign-in)
 ─────────────                   ───────────────────                     ──────────────────
 signal_phone_start ──────────▶  session in memory (3 h) ──── link / QR ──▶ /signal/<id>
                                 GET  /api/mixing/signal/<id>/audio.wav ◀── plays it (Web Audio, loops)
 signal_phone_check ──────────▶  waits for the phone       ◀── POST …/phone {playing, at-mic}
                                 listens on the channel (console meters, only while checking)
                                 writes its advice  ───── SSE …/events ───▶ message, live level
 signal_phone_update ─────────▶  next mic / done           ───── SSE ─────▶ next step / thanks
 signal_phone_summary            the table of every mic, compared with its model's median
```

- **Tools** (`app/apps/server/src/service/mixing/tools/signal/`, REST at `POST /api/mixing/tools/<name>` and MCP):
  - `signal_phone_start` (`mixing.control`): creates the page with its mics and signal (voice, pink noise, sweep, tone).
  - `signal_phone_check` (`mixing.control`): one mic. It waits for "I'm at the mic", listens in short windows until the level is good, and writes the advice on the page. It judges the level while the signal is there, against what that mic model at its preamp gain should read with a phone at the grille.
  - `signal_phone_update` (`mixing.control`): the next mic, a message, or done/cancelled.
  - `signal_phone_summary` (`mixing.view`, read only): the table of every mic checked.
  - `app_signal_sessions` (`mixing.view`, read only): what the Rooms panel shows.
- **The page** is public: anyone with the link can open it, with no account. The link holds a random 96-bit id and expires after three hours. It reads the steps' words (never their channels) and posts only the phone's own state. Its routes are in `app/apps/server/src/routes/mixing-signal.ts` and in the OpenAPI spec. The page itself is the client's `/signal/$id` route, a standalone page that follows the phone's light or dark theme.
- **No polling, no idle traffic**: the phone gets its state and the live level over server-sent events. The desk's panel is refreshed by a `mixing_changed {what: 'signal'}` ping over /ws, sent only to sockets watching Mixing. The console streams meters only while a check listens.
- **The phone's limits**: a phone speaker has almost no bass. The check proves a mic works, is on the right channel and how sensitive it is; low end, the high-pass and proximity effect are judged with the real source.

## What came from AI Mixing, and what replaced it

| AI Mixing | Church Hub |
|---|---|
| The remote server, its auth and invites, the tunnel (remote-access, tunnel, paired-hosts, host-connection, mobile-host, rtc/remote-window, window-requests; RemoteAccess, RemoteSession, JoinComputer, ThisComputer, TunnelBanner, HostsScreen) | Church Hub's pairing (Settings › Phones), its accounts and `mixing.*` permissions, the LAN web app and WebRTC remote access |
| `app-data/host-api.ts` (the desktop app asking the local host) | Not needed: the mixing service runs in Church Hub's own server |
| Native `remote/` (signal.rs, signal.html, join.html), the aim-mobile plugin, mobile.rs, the ai-mixing-host and ai-mixing-join binaries | `routes/mixing-signal.ts` and the React `/signal/$id` page; joining is Church Hub's pairing; the phone app is Church Hub's Tauri mobile shell |
| `ringout/signal-sessions.ts` (sessions in files) | `service/mixing/signal/sessions/` (in memory, three hours, pushed over SSE) |
| `ringout/phone-levels.ts`, the mic library, the test signals | `service/mixing/signal/levels/`, `signal/micProfiles/` (the stage mics the check compares), `signal/testSignal/` |
| The four `signal_phone_*` tools | Same names, under `tools/signal/` |
| docs remote-access.md, remote-session.md, mobile.md | This page, [mobile-apps.md](mobile-apps.md) |
| Scripts signal-page-dev.ts, signal-page-shots.ts, remote-bench.mjs | The e2e specs `mixing-signal-phone.api.spec.ts` and `mixing-signal-page.spec.ts` |
