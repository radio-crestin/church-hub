---
description: Bus structure and bus processing on X32/X Air - planning buses, subgroups, drum and vocal bus compression, parallel compression, matrices for fills and the livestream. Use when designing the bus layout, grouping instruments, or processing groups.
argument-hint: "[goal, e.g. 'plan buses for a 5-piece worship band' or 'drum bus glue']"
---

# Buses, subgroups, matrices

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Buses carry audio (monitors, FX feeds, subgroups); DCAs only move faders (`mixing-channels`). Use a subgroup when a group needs shared processing, a DCA when it only needs one fader.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its speakers, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind the layout are in `mixing-reference`; to set up the whole console, the `console-setup` playbook if `list_playbooks` has it.

## Plan the buses

| X32 (16 buses) | Use |
|---|---|
| 1–6 | Mono wedges |
| 7–10 | Two stereo in-ear pairs (`/config/buslink/7-8`, `/config/buslink/9-10`) |
| 11–12 | Drum subgroup (stereo), or drum parallel compression |
| 13–16 | FX sends 1–4 |

| X Air (6 buses + 4 FX sends) | Use |
|---|---|
| 1–4 | Wedges, or 2 stereo in-ear pairs (`/config/buslink/1-2`, `/config/buslink/3-4`) |
| 5–6 | More wedges, or a stereo livestream/recording feed |
| FX 1–4 | Effects, via sends 07–10 |

X Air buses are outputs only: no subgroups into the main here, so group with DCAs. Name every bus (`config/name`) after its destination ("Wedge Vox", "IEM Drums", "Stream").

## X32 subgroup

Order matters, otherwise the channels drop out of the speakers for a moment:
1. Bus fader 0 dB, `mix/st` `"ON"` (the bus goes to main), bus unmuted.
2. On each channel: send to the bus `type` `"POST"` (or `"GRP"`), `level` 0 dB, `on` `"ON"`.
3. Only then, with the person's OK, `mix/st` `"OFF"` on those channels so they reach the main only through the bus. Check meters after each channel. Never during a service.

## Bus processing

| Bus | EQ | Compressor | Target GR |
|---|---|---|---|
| Drums (glue) | low shelf +1 at 60 Hz, cut 400 Hz −1…−2 | `"4.0"`, attack 10–30 ms, release 100 ms or auto, knee 2 | 2–4 dB |
| Drums (parallel, blended under) | boost 80 Hz and 8 kHz +2 | `"10"`, attack 0–2 ms, release 100–200 ms; or on a bus `dyn/mix` 50 % | 10–15 dB, then bus fader low (−10 dB) and bring up |
| Vocals | cut 250 Hz −1, air +1 | `"2.0"`, attack 10–20 ms, release 100 ms | 1–3 dB |
| Wedge | notches from ringing out (`mixing-eq`), `HCut` 12 kHz | safety: `"10"`, attack 1–5 ms | 0 dB normally; only catches |
| In-ear | gentle, by the musician | limiter: `"20"`, attack 0, release 50 ms | 0 dB normally |
| Livestream feed | gentle tilt for small speakers and phones | `"2.0"`–`"3.0"`, slow attack, then a limiter at −1 dBFS | 2–4 dB |

Use the sidechain filter (`dyn/filter/on`, `LC12` 80–100 Hz) on drum and mix buses so the kick doesn't pump everything. `mixing_busses` sets a bus's blocks in one call.

## Matrices (X32)

Mixes of buses and main for other speakers or feeds: `/mtx/01` …. Feed them from the main (`/main/st/mix/01/on`, `/main/st/mix/01/level`) and buses (`/bus/01/mix/01/level`). Typical in a church: front fills (main −6 dB with less low end via `/mtx/01/eq`), delay speakers for the back pews or the balcony, the foyer or a mothers' room, a livestream or recording feed with its own compressor. Output delay and patching are set on the console.

## Verify and roll back

- `osc_get_meters` `bus` (and `matrix`), read several times: bus peaks under −6 dBFS; for a subgroup, the main level unchanged after the switch. `osc_get_meters` `compressor` shows a bus's gain reduction where the console sends it; otherwise judge by the bus level and by ear.
- Undo one move with `osc_undo_change` (change ids from `osc_list_changes`); a re-structure comes back change by change, newest first, until whole-console snapshots land.
