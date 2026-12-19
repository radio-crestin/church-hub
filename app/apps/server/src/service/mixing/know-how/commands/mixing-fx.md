---
description: Effects on X32/X Air - choosing reverbs and delays, pre-delay and decay, tempo-synced delay times, modulation, FX return EQ and levels, insert effects. Use when adding space or depth, when the mix is too dry or too washy, or setting up the FX rack.
argument-hint: "[goal, e.g. 'vocal reverb for a hymn at 72 bpm' or 'mix too washy']"
---

# FX: reverb, delay, modulation

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Effects put sources in a space and give the mix depth. Two or three shared effects make a coherent room; one per channel makes a mess. If you notice the reverb, it's probably too much: you should miss it when it's muted. Many church halls are already live: start with less.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its sound) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Vocals:** before changing a singer's effects, `vocal_blend_context` (who sings, the sound notes about them, the song): what the person wrote wins. Write each change and its reason with `sound_note_add` (kind "changed"). To blend all the singers with a shared reverb and delay, the `vocal-blend` playbook if `list_playbooks` has it.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind the standard rack are in `mixing-reference`.

## Workflow

1. Read the rack: `osc_get_state` with `section` `fx` (types and parameter positions), the returns (X32 `/fxrtn/01`…, X Air `/rtn/1`…) and which bus feeds which slot (bus names; ask if unclear).
2. Pick the type for the job (below) and set it with `/fx/1/type` `"PLAT"` (`mixing_fx`). Changing a type on a slot that is in use changes the sound immediately: mute its return first (`mix/on` `"OFF"`) and confirm; never during a service.
3. Shape decay and pre-delay. `/fx/1/par/01`…`/fx/1/par/64` are each control's position as 0–100 % of its own range, unlabelled, in an order that differs per type: read them, move one 5–10 % at a time while the person listens, or ask the person to dial the exact ms/s on the console. Say which you're doing.
4. EQ the return, not the effect: band 1 `LCut` at 200–300 Hz (no mud), band 4 `HCut` at 6–10 kHz (no harsh tails). E.g. `/fxrtn/01/eq/1/type` `"LCut"`, `/fxrtn/01/eq/1/f` 250.
5. Return fader at 0 dB, effect amount from the channel sends (`mixing-sends`, `"POST"`). Bring sends up from off until it's just audible, then back 2 dB.

## Types

`/fx/N/type` takes the name: reverbs `HALL AMBI RPLT ROOM CHAM PLAT VREV VRM GATE RVRS`; delays `DLY 3TAP 4TAP MODD`; modulation `CRS FLNG PHAS DIMC FILT ROTA PAN SUB`; combos `D/RV CR/R FL/R D/CR D/FL`; EQ `GEQ2 GEQ TEQ2 TEQ P1A P1A2 PQ5 PQ5S`; dynamics `DES2 DES WAVD LIM CMB CMB2 FAC FAC1M FAC2 LEC LEC2 ULC ULC2`; colour `ENH2 ENH EXC2 EXC IMG EDI SON`; amps `AMP2 AMP DRV2 DRV`; pitch `PIT2 PIT`. X32 slots 5–8 take only the insert types (EQ, dynamics, colour, amps, `PHAS FILT PAN SUB`). Which bus feeds which slot is set on the console.

## A standard rack

| Slot | X32 | X Air |
|---|---|---|
| 1 | Vocal plate `PLAT`, 1.2–2 s | Vocal plate `PLAT` |
| 2 | Drum room/plate `ROOM`, 0.6–1 s | Short room `ROOM`, or `D/RV` to save a slot |
| 3 | Vocal delay `DLY`, tempo-synced | Delay `DLY` |
| 4 | Hall `HALL` for slow songs and choir, or chorus `CRS` / doubler `PIT` | Chorus `CRS` or `PIT` doubler |
| 5–8 | Inserts: `GEQ` on monitor buses, `DES2` for vocals, `LIM` | (no extra slots) |

## Reverb choice

| Type | Character | Decay | Pre-delay | For |
|---|---|---|---|---|
| `PLAT` | bright, dense, no early reflections | 1.2–2 s | 30–80 ms | Lead vocal, snare |
| `HALL` | big, smooth | 2–3.5 s | 40–100 ms | Slow songs, hymns, strings, choir |
| `ROOM` | short, natural | 0.4–1 s | 0–10 ms | Drums, guitars, "same room" glue |
| `CHAM` | warm, mid-focused | 1–1.8 s | 20–40 ms | Vocals in acoustic sets |
| `AMBI` | early reflections, no tail | 0.2–0.5 s | 0–5 ms | Width and depth without wash, speech if any |
| `GATE` | gated tail | 0.3–0.5 s | 0 ms | 80s snare and toms |
| `VREV` / `VRM` | vintage character | | | Special colour |

Pre-delay keeps the dry sound clear in front of its reverb: longer pre-delay = closer, more intelligible vocal. For tempo feel, use a 1/32 or 1/64 note (below), and a decay that ends before the next downbeat on fast songs. A hall that already rings for a second or more needs little or no added reverb.

## Delay times

Quarter note (ms) = 60000 / BPM. Multiply: 1/2 = ×2, dotted 1/8 = ×0.75, 1/8 = ×0.5, 1/8 triplet = ×0.333, 1/16 = ×0.25.

| BPM | 1/4 | dotted 1/8 | 1/8 | 1/16 |
|---|---|---|---|---|
| 80 | 750 | 563 | 375 | 188 |
| 100 | 600 | 450 | 300 | 150 |
| 120 | 500 | 375 | 250 | 125 |
| 140 | 429 | 321 | 214 | 107 |

| Use | Time | Feedback | Return EQ |
|---|---|---|---|
| Slapback (vocal thickening) | 80–140 ms | 0 (one repeat) | `HCut` 4–6 kHz |
| Rhythmic vocal throw | dotted 1/8 or 1/4 | 20–35 % (2–4 repeats) | `LCut` 300 Hz, `HCut` 4–6 kHz |
| Ambient guitar | 1/4 or dotted 1/8 | 30–50 % | `HCut` 5 kHz |
| Speech, prayer, reading | none | | Delay and big reverb hurt intelligibility |

Each repeat should be darker than the dry sound so it sits behind. Ride the vocal delay send up only on the last word of a line, not on every word.

## Modulation and doubling

- Chorus `CRS`, `DIMC`: clean guitars, keys pads, backing vocals; return low, under the dry signal.
- Pitch `PIT` as a doubler: ±5…±10 cents left/right with 10–20 ms delay widens a lead vocal or guitar without a chorus wobble.
- Rotary `ROTA` on organ, tremolo `PAN` on guitar: insert or send, to taste.

## Insert effects

Inline on one channel or bus: X32 slots 5–8 (or 1–4), X Air any slot. Set the slot's type, then on the strip the slot and side (X32 `insert/sel` `"FX5L"`, X Air `insert/fxslot` `"Fx1A"`) and `insert/on` `"ON"`; `mixing_fx` takes either as `insert.sel`. Examples: `GEQ` on a wedge bus for ringing out, `DES2` on vocals, `LIM` on the main.

Effects on the computer (host FX, the person's own plugins) are not in Church Hub yet: see `host-fx` for what they would do; use the console's rack.

## Problems

- Muddy mix: return `LCut` higher (300–400 Hz), shorter decay, less send on low instruments.
- Vocal far away: more pre-delay, less send.
- Echoes clash with the groove: tempo-sync, lower feedback.
- Effect heard with the channel fader down: the send is `"PRE"`; make it `"POST"`.
- Sermon, prayer, announcements: mute the FX returns (a mute group "FX" makes it one switch; the person's scene overrides in Mixing can do it per scene).

## Verify and roll back

- Compare a section with the effect on and off: the analyser should not gain energy below 300 Hz from the reverb; the main level should rise no more than 1–2 dB.
- Undo: mute the return for an instant comparison; `osc_undo_change` (change ids from `osc_list_changes`).
