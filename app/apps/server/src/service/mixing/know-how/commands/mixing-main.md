---
description: Main bus on X32/X Air - headroom, master EQ, mix-bus compression, limiting, loudness targets for the hall, livestream and recordings, mono compatibility. Use when working on the overall level, tone or translation.
argument-hint: "[goal, e.g. 'livestream at -14 LUFS' or 'mix harsh in the hall']"
---

# Main bus

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

The main bus feeds the speakers (and often the livestream): every move here affects everything and everyone. Fix problems on the channels first; the main gets gentle, broad moves and a safety ceiling. Church Hub never lets an agent mute or lower the main: to bring the whole mix down, lower the channels or DCAs, or ask the operator to move the main.

Main is `/main/st` on X32 (plus `/main/m` mono/centre), `/lr` on X Air: `mix/fader`, `mix/on`, 6-band `eq`, `dyn`, `insert`. `mixing_main` sets its blocks in one call.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its speakers) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons are in `mixing-reference`.

## Workflow

1. Read the main strip and watch `osc_get_meters` `main` through the loudest song, several reads: peaks −10…−6 dBFS, main fader at or near 0 dB. If peaks hit −3 or higher, lower the channel faders or DCAs together (or the gains), not the main fader: the main fader sets the level in the hall, so moving it is the operator's call.
2. Record the analyser on the main for 60–120 s of the full mix (`osc_start_rta_recording` with the main as `source`, then `osc_stop_rta_recording`, `osc_generate_spectrogram_png`, `osc_generate_spectrogram`): the tone over time and the main's peaks. Audio recordings (RMS, crest factor, phase) come later.
3. Then, if needed: EQ, compression, limiting, in that order, one at a time.

## Master EQ

Broad, small and few (±1–2 dB, Q 0.7–1.5, shelves). The hall or speaker problem belongs on the system processor or a GEQ insert, not here, but in a pinch:
- Boomy hall: `PEQ` 125–250 Hz −1…−3.
- Harsh / tiring: `PEQ` 2.5–4 kHz −1…−2.
- Dull: `HShv` 10 kHz +1…+2.
- Subs overloading: `LCut` 30–35 Hz.

## Mix-bus compression (glue)

`dyn/ratio` `"2.0"` (or `"1.5"`), `dyn/attack` 20–30 ms, `dyn/release` 100–300 ms or `dyn/auto` `"ON"`, `dyn/knee` 3, sidechain `LC12` 80 Hz, threshold for 1–3 dB gain reduction on the loud parts. More than 3 dB and the mix starts pumping and losing punch.

## Safety ceiling

- Live: a limiter on the main protects the speakers from a dropped mic or a playback at full scale. X32: a `LIM` slot inserted on the main (`insert/sel` `"FX5L"`, `insert/on` `"ON"`) or the main compressor as a limiter: `"20"`, attack 0–1 ms, release 50–100 ms, threshold −6 dBFS. It should only touch rare peaks.
- Livestream / recording: ceiling −1 dBFS true-peak-safe; keep the mix's peaks under −3 before the limiter.

## Loudness targets

There is no LUFS meter in these tools: the main's meter over time is a rough proxy. Say so, and recommend a real LUFS meter (in OBS or on a recording; Python's `pyloudnorm`, `analyze-python`) for the livestream.

| Destination | Target |
|---|---|
| YouTube, Facebook live, Spotify | −14 LUFS integrated, −1 dBTP |
| Apple Music | −16 LUFS |
| Podcast (sermon) | −16 LUFS stereo (−19 mono), −1 dBTP |
| Broadcast EU (EBU R128) / US (ATSC A/85) | −23 LUFS / −24 LKFS |
| The hall | not a LUFS target: set by what the congregation finds comfortable and the church agreed, measured with an SPL meter at the mix position (often speech 75–80 dB(A), contemporary worship 85–95 dB(A)) |

Crest factor: 8–14 dB is a healthy live mix, under 6 dB over-compressed, over 18 dB very dynamic (choir, classical, raw recordings).

## Mono and stereo

- Many halls and most phones are effectively mono: a stereo source out of polarity thins out or vanishes there. Check stereo pairs with `mixing-input` (polarity).
- X32: `/main/m` feeds a centre cluster or mono fills; `/config/mono/mode` `"LCR"` makes the mono bus a centre channel and pan positions include it. Changing it is a system change: confirm.

## Verify and roll back

- Record the analyser on the same passage again and compare the spectrogram and the main's peaks with the first one; the level difference should be what you intended (±1 dB).
- Undo: `osc_undo_change` (change ids from `osc_list_changes`), or set `dyn/on` / `eq/on` `"OFF"` to compare instantly.
