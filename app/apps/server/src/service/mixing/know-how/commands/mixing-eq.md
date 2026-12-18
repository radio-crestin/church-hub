---
description: Channel and bus EQ on X32/X Air - tone per source, mud, harshness, masking between instruments, ringing out feedback. Use when something sounds muddy, boxy, harsh, thin, buried, or rings.
argument-hint: "[channel or problem, e.g. 'lead vocal harsh' or 'ring out wedge bus 1']"
---

# EQ

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

EQ fixes what the mic position and the high-pass couldn't. Cut narrow to remove a problem, boost wide to add character, and judge it in the mix, not soloed.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its mics, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Vocals:** before changing a singer's channel, `vocal_blend_context` (who sings on it, their voice, the sound notes about them; `sound_notes_get` for more): what the person wrote wins. Write each change and its reason with `sound_note_add` (kind "changed"). To blend all the singers, run the `vocal-blend` playbook if `list_playbooks` has it.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind these starting points are in `mixing-reference`.

## Start from the mic

What mic is on the channel, and which wedge or speaker it hears, is in the room memory (else ask, and save it there). The source picks the starting point below; a close directional mic adds proximity boom (cut or raise the high-pass before boosting elsewhere). A ring from a wedge or speaker the mic hears is fixed by moving the wedge into the mic's null or with a notch on that monitor mix, not with channel EQ.

## Workflow

1. Read the strip's `eq` block (`osc_get_state` with the channel, or `osc_get_parameter` with the band addresses) and its high-pass; check gain is right (`mixing-input`).
2. Find the problem: ask what the person hears; look at the analyser on that channel (`osc_get_rta`, or record 30–60 s with `osc_start_rta_recording` `source` the channel, then `osc_generate_spectrogram_png`). A bright band that is always there is a resonance; a build-up across many channels at 200–400 Hz is mud.
3. Make one move per band, in one call (`mixing_eq`, or `osc_set_parameter` with `params`): e.g. cut boxiness on band 2: `eq/2/type` `"PEQ"`, `eq/2/f` 400, `eq/2/g` −3, `eq/2/q` 2, and make sure `eq/on` is `"ON"`.
4. Level-match: a boost makes it louder and "better"; pull the fader by about half the boost before judging.
5. Check it: the analyser again on the same passage, and ask the person what changed.

Channel EQ has 4 bands (1 = lowest by convention), bus and main 6. Q: 0.7–1.5 for musical boosts, 2–4 for problem cuts, 6–10 for notches. `LShv`/`HShv` for broad tilt, `LCut`/`HCut` as extra filters (band 4 `HCut` at 6–8 kHz takes fizz off guitars).

## Frequency map

| Range | Too much | Too little |
|---|---|---|
| 20–60 Hz | rumble, stage thump, wasted headroom | no weight in kick/bass |
| 60–250 Hz | boom, proximity effect | thin |
| 200–500 Hz | mud, boxiness | hollow |
| 500 Hz–1.5 kHz | honky, nasal | no body in the mids |
| 2–5 kHz | harsh, shouty, feedback-prone | dull, no intelligibility |
| 5–9 kHz | sibilance, cymbal splash | no definition |
| 10–16 kHz | hiss, brittle | no air |

## Starting points

| Source | Cut | Boost | HCut / notes |
|---|---|---|---|
| Kick | 300–500 Hz −3…−6, Q 2 | 50–70 Hz +2…+4, Q 1.4; beater 3–5 kHz +2…+4 | |
| Snare | ring 400–900 Hz −3…−6, Q 5–8 (find it) | body 150–250 Hz +2; crack 2–5 kHz +2 | shelf 10 kHz +2 for air |
| Toms | 300–600 Hz −3…−5, Q 2 | fundamental rack 100–200, floor 70–120 +2; attack 3–5 kHz +2 | |
| Overheads | 400–800 Hz −2…−4; harsh 2–4 kHz −2 | shelf 10–12 kHz +1…+3 | |
| Bass | 200–300 Hz −2…−4 | weight 60–100 Hz +2; growl 700 Hz–1 kHz +2; string 2–4 kHz +1…+2 | HCut 5–8 kHz on a noisy DI |
| Electric guitar | 200–400 Hz −2…−4 | presence 1.5–3 kHz +1…+3 | HCut 6–8 kHz |
| Acoustic guitar | boom 150–250 Hz −3…−5 | sparkle 3–5 kHz +2, air 10 kHz +2 | |
| Piano / keys | 200–400 Hz −2…−3 | presence 2–5 kHz +1…+2 | pads: cut 1–3 kHz −2 to make room for vocals |
| Lead vocal | mud 200–400 Hz −2…−4; nasal 800 Hz–1.2 kHz −2; harsh 2.5–3.5 kHz −2, Q 3 | presence 3–5 kHz +1…+2 (careful near wedges), air shelf 10–12 kHz +2 | sibilance 5–8 kHz: de-ess (`mixing-compressor`) before cutting |
| Backing vocals, choir | 200–400 Hz −3 | none, or air +1 | cut 2–4 kHz −2 to sit behind the lead |
| Speech, preacher | proximity 150–250 Hz −2…−4 | intelligibility 3–5 kHz +1…+3 | de-ess 5–8 kHz |
| Playback | none | none | leave flat; at most a gentle cut to fit the room |
| FX returns | 200–300 Hz `LCut` | none | `HCut` 6–10 kHz |

## Masking

Two sources in the same band blur each other. Give each its own: kick owns 50–70 Hz, bass 80–120 Hz (cut 60 Hz on bass or 100 Hz on kick, 2–3 dB); guitars and keys yield 2–4 kHz to the vocal; panning (`mixing-channels`) separates more than EQ does.

## Ringing out (monitors or a vocal mic)

Do it before the service, at moderate level, with the person present and ready to pull the fader; the `ring-out` playbook walks it if `list_playbooks` has it.
1. Raise the wedge send (or channel) 1–2 dB at a time until the first ring starts; pull back 3 dB at once.
2. Find the frequency: the analyser (`osc_get_rta` read while it rings, or a short analyser recording and `osc_generate_spectrogram_png`: a thin bright line held at one frequency).
3. Notch it on the bus EQ (6 bands): `PEQ`, Q 6–10, −3…−6 dB. Repeat for at most 3–5 rings, then stop: more notches hollow the sound.
4. Leave the send 3–6 dB below the new ring point. Save each ring found in the room memory (which mic, which wedge, the frequency).

## Verify and roll back

- The analyser on the same passage: the problem band lower, the ring gone or reduced; meters show no level jump.
- Compare by switching `eq/on` `"OFF"`/`"ON"`. Undo with `osc_undo_change` (change ids from `osc_list_changes`).
