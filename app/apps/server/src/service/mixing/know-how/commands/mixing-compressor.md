---
description: Compression on X32/X Air channels and buses - ratio, threshold, attack/release per source, parallel compression, sidechain filter, de-essing. Use when a source is uneven, too peaky, lacks punch or sustain, or is sibilant.
argument-hint: "[channel or goal, e.g. 'bass more even' or 'de-ess lead vocal']"
---

# Compressor

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Compress for a reason: to even out a performance, to shape a transient, or to glue a group. Every dB of gain reduction is a dB less dynamics; live, it also raises the stage bleed and the feedback risk by the makeup gain.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its mics, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Vocals:** before changing a singer's channel, `vocal_blend_context` (who sings on it, their voice, the sound notes about them; `sound_notes_get` for more): what the person wrote wins. Write each change and its reason with `sound_note_add` (kind "changed"). To blend all the singers, run the `vocal-blend` playbook if `list_playbooks` has it.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind these starting points are in `mixing-reference`.

## How the controls work here

- `dyn/thr` sets where it starts; read the gain-reduction meter (`osc_get_meters` `compressor`) to judge, not the number.
- `dyn/ratio` takes the label as a string: `"3.0"`, `"4.0"`, `"10"`.
- `dyn/attack`: slow (10–30 ms) lets the transient through (punch); fast (0–5 ms) catches it (control).
- `dyn/release`: short sounds aggressive and can pump; long is smooth but may not recover between notes. Aim for the gain reduction to return to zero just before the next beat or phrase. `dyn/auto` `"ON"` lets the console choose.
- `dyn/knee` 0 hard … 5 soft; soft (2–3) for vocals and bass. `dyn/det` `"RMS"` reacts to loudness (smooth), `"PEAK"` to peaks (drums).
- `dyn/mgain`: make up the average level lost, no more. Set it after the threshold, in steps of 2 dB.
- `dyn/mix`: parallel compression inside the channel; 30–60 % keeps the transients and adds density.
- `dyn/filter/*`: sidechain filter. `LC12` at 80–120 Hz stops low notes or kick bleed from pumping the compressor.
- X32: `dyn/pos` `"PRE"` (before EQ, the usual) or `"POST"` (after EQ, so EQ boosts get compressed). X Air has no `pos`.
- `mixing_compressor` sets the whole block in one call.

## Workflow

1. Gain and EQ first. Read the `dyn` block and watch `input` and `compressor` meters through the loudest section (several reads).
2. Set ratio, attack, release, knee from the table, threshold high (−10), then lower it 2–3 dB at a time until the gain reduction shows the target on the loud parts.
3. Make up the gain; compare with `dyn/on` at matched level.

## Starting points

| Source | Ratio | Attack | Release | Knee | Target GR | Notes |
|---|---|---|---|---|---|---|
| Kick | `"4.0"` | 10–30 ms | 50–100 ms | 1 | 3–6 dB | Slow attack = more beater click |
| Snare | `"4.0"` | 5–15 ms | 80–150 ms | 1 | 3–6 dB | Parallel `dyn/mix` 50 % for fatness |
| Toms | `"3.0"` | 10–20 ms | 100–200 ms | 1 | 2–4 dB | Usually the gate is enough |
| Overheads | `"2.0"` | 20–30 ms | 100–200 ms | 3 | 0–2 dB | Often none |
| Bass | `"4.0"` | 10–30 ms | 100–300 ms or auto | 2–3 | 4–8 dB | Sidechain `LC12` 60 Hz if it pumps |
| Electric guitar | `"2.5"`–`"3.0"` | 10–20 ms | 100–200 ms | 2 | 2–4 dB | Distorted amps: none |
| Acoustic guitar | `"3.0"` | 10–20 ms | 100–200 ms | 2 | 3–6 dB | |
| Keys / piano | `"2.0"` | 10–30 ms | 100–300 ms | 3 | 2–3 dB | |
| Lead vocal | `"3.0"`–`"4.0"` | 3–10 ms | 80–150 ms | 2–3 | 4–8 dB peaks | `"RMS"`; add sidechain `LC12` 100 Hz |
| Backing vocals | `"4.0"`–`"5.0"` | 3–10 ms | 80–120 ms | 2 | 6–8 dB | Tighter than the lead, sits behind |
| Speech, preacher | `"3.0"` | 5–10 ms | 100–200 ms | 3 | 4–6 dB | Evens a voice that drops and rises; then a ceiling on the bus/main |
| Choir (area mics) | `"2.0"` | 10–20 ms | 150–300 ms | 3 | 2–3 dB | Gentle: choir dynamics are the music |
| Playback | none | | | | | Already mastered |
| Brass / horns | `"3.0"` | 5–10 ms | 100 ms | 2 | 3–6 dB | |

## De-essing a vocal

- X32: insert a de-esser: set a free insert slot (`/fx/5/type` `"DES2"`), then on the channel `insert/sel` `"FX5L"`, `insert/on` `"ON"`. X Air: same with one of `/fx/1`…`/fx/4` and `insert/fxslot` `"Fx1A"` (that slot is then not available as a send effect). Ask the person to set the de-esser band (5–8 kHz) and range (3–6 dB) on the console if the slot parameters are unclear.
- No free slot: the channel's own compressor keyed on sibilance (`dyn/filter/on` `"ON"`, `dyn/filter/type` `"3.0"`, `dyn/filter/f` 6500, attack 0–1 ms, release 50 ms), at the cost of using it for de-essing only.

## Verify and roll back

- Read `osc_get_meters` `compressor` through a full song: the gain reduction should move with the phrasing and fall back to zero between phrases. Always high = threshold too low. Never moving = doing nothing: lower the threshold or turn it off.
- Undo: `dyn/on` `"OFF"` for an instant comparison, then `osc_undo_change` (change ids from `osc_list_changes`).
