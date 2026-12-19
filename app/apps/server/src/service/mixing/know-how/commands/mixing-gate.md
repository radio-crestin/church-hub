---
description: Gates, expanders and ducking on X32/X Air - threshold, range, attack/hold/release and key filters per source. Use for drum bleed, amp hiss, noise between phrases, or ducking music under speech.
argument-hint: "[channel or source, e.g. 'toms' or 'duck music under ch 1']"
---

# Gate, expander, ducking

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

A gate should be inaudible: it removes what lives between the notes, never the note itself. Gain must be right first (`mixing-input`); a gate on a wrong gain chatters.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its mics, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind these starting points are in `mixing-reference`.

## Choose the tool

- `GATE`: hard on/off. Toms, kick, snare in a loud kit.
- `EXP2` / `EXP3` / `EXP4`: expander with ratio 1:2…1:4, gentler. Vocals, speech, guitar amps, anything where a hard close would be heard.
- `DUCK`: turns this channel down while the key source plays. Background music under the person speaking or praying.
- No gate: overheads, bass, keys, playback, acoustic instruments, choir mics, most vocals in a quiet room. Never a hard gate on the preacher's mic: a quiet word cut off is worse than a little noise.

## Workflow

1. Read the strip's `gate` block (`osc_get_state` with the channel) and watch `osc_get_meters` `input` with the source playing and with it silent: the gap between the hit level and the bleed or noise level is your window.
2. Start safe: `range` small (10 dB), threshold just above the bleed. Then the key filter, then widen the range.
3. Set it in one call (`mixing_gate`, or `osc_set_parameter` with `params`), e.g. a rack tom: `gate/mode` `"GATE"`, `gate/thr` −35, `gate/range` 25, `gate/attack` 0, `gate/hold` 60, `gate/release` 250, `gate/filter/on` `"ON"`, `gate/filter/type` `"2.0"`, `gate/filter/f` 120, `gate/on` `"ON"`.
4. Watch `osc_get_meters` `gate` (gain reduction) through a passage, several reads: it should open on every hit, close between, never flutter.

## Starting points

| Source | Mode | Threshold | Range | Attack | Hold | Release | Key filter |
|---|---|---|---|---|---|---|---|
| Kick | GATE | 10–15 dB under the hit | 20–40 dB | 0–1 ms | 20–50 ms | 80–150 ms | `HC12` at 150 Hz, or `2.0` at 60–80 Hz |
| Snare | GATE | just above hat/kick bleed | 10–20 dB | 0–1 ms | 30–60 ms | 100–200 ms | `2.0` at 200 Hz (ignores kick and hat) |
| Rack tom | GATE | under the softest fill | 20–30 dB | 0 ms | 50–100 ms | 200–350 ms | `2.0` at the fundamental, 100–200 Hz |
| Floor tom | GATE | as rack | 20–30 dB | 0 ms | 80–150 ms | 300–600 ms | `2.0` at 70–120 Hz |
| Guitar amp (noisy) | EXP2 | just above the hiss, −50…−40 | 10–15 dB | 2–5 ms | 50 ms | 200–400 ms | none |
| Lead vocal (loud stage) | EXP2 | under the quietest phrase | 6–10 dB | 1–3 ms | 50–100 ms | 250–500 ms | `LC12` at 150 Hz |
| Speech, pulpit mic | EXP3 | under the softest word | 8–15 dB | 1–5 ms | 100 ms | 300–600 ms | `LC12` at 120 Hz |
| Music ducked by a voice | DUCK, `keysrc` = voice channel | 10 dB under speech level | 6–15 dB | 5–20 ms | 200–500 ms | 500–1500 ms | `2.0` at 1–2 kHz (speech band) |

Thresholds are relative: always set them from the meters, never copy a number blind.

## Pitfalls

- Chattering (fast open/close): raise hold, lengthen release, or lower the threshold a little.
- Clipped starts of notes: attack 0, threshold lower, or use an expander.
- Cymbals pumping in the tom mics' bleed: more range only after the key filter rejects them.
- Lowering a threshold on an open vocal mic near wedges can let feedback build: small steps.
- `keysrc`: 0 = the channel itself; on X32 1–32 = channels 1–32. Read the current value and confirm other numbers with the person before relying on them.

## Verify and roll back

- Read `osc_get_meters` `gate` several times through a busy passage: gain reduction high between hits, near zero on them, steady. Ragged, jumping values = chatter.
- Too much: switch `gate/on` `"OFF"` to compare instantly, then `osc_undo_change` (change ids from `osc_list_changes`).
