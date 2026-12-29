---
description: Diagnose a mix on X32/X Air from meters, the analyser and analyser recordings - clipping, feedback, noise, mud, harshness, gate chatter, over-compression - and propose ranked fixes with exact values. Use when something sounds wrong and the cause is unclear, or for a mix check-up.
argument-hint: "[symptom or scope, e.g. 'mix sounds muddy' or 'check all drums']"
---

# Analyse a mix

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Diagnose like a systems engineer: evidence first, one cause at a time, the fix that solves the most with the least.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its mics, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Show, then apply:** `map_highlight` the controls and the values you propose, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Listen with the person:** the channels' audio tells you what each one carries (step 1), not how the hall sounds: the person's ears are your room microphone. Ask what they hear, where in the hall, and when.

## 1. Capture

1. `osc_get_state` (whole console, or the strips in question) so you can relate what you measure to the settings.
2. Quick look: `osc_get_meters` `all` three times a few seconds apart while the band plays; `osc_get_rta` for the analyser now.
3. Recording: 30–120 s of representative material (the loudest song, plus a quiet passage if noise is the question): `osc_start_rta_recording` with `intervalMs` 100 (50 for drums and gates), `source` the strip to analyse (the main, or one channel), `maxDurationSeconds` to stop by itself. Then `osc_stop_rta_recording`, `osc_generate_spectrogram_png` (the picture) and `osc_generate_spectrogram` (each strip's average, peak, lowest and clipped moments, a text heat map, the analyser per octave).
4. What changed meanwhile: `osc_list_changes` (a level jump may be a fader someone moved, not the band).
5. The channels' audio: `audio_listen` (one channel on its own, or what a speaker, bus or the main gets, side by side) or `audio_capture` (every USB send as it is now), both a window of the running recording when there is one, never a second recording, then `audio_analyze` (levels, LUFS, clipping, noise floor, ringing peaks with their Q, build-ups, masking, delay between two mics, pre against post) and `mix_check` (what each channel needs: role, empty mics, mud and harshness, gate, compressor and high-pass suggestions, the instrument masking each voice). A finished service: the same on its multitrack recording (`recording_list`, `recording_analyze`). One strip on the console's phones, when the person wants that: `listen` (ask first during a service).
6. Deeper numbers (loudness, comparing takes, trends in the change log): Python, `analyze-python`.

## 2. Read the evidence

| Evidence | Look for | Means |
|---|---|---|
| Levels (meters, the recording's heat map) | peaks above −6 dBFS, clipped moments | gain too hot (`mixing-input`) |
| | mostly very low while playing | gain too low, noise risk |
| Gate meter (`osc_get_meters` `gate`, read often) | jumping between reads during a phrase | chatter: hold/release/threshold (`mixing-gate`) |
| | high during notes | gate cutting the note: threshold too high |
| Compressor meter (`compressor`) | high for the whole song | over-compression (`mixing-compressor`) |
| | never moves | compressor doing nothing: lower threshold or turn it off |
| Analyser spectrogram | thin bright line held at one frequency | ring or feedback: notch it (`mixing-eq`) |
| | broad bright band 200–500 Hz | mud: high-passes, low-mid cuts on several channels |
| | bright 2–5 kHz across the song | harshness |
| | dark above 8 kHz | dull mix, or high cuts too low |
| The main's level over a song | swinging widely | uneven balance or dynamics: ride the DCAs, compress the source |
| The person | hiss or hum between songs | gain structure, gates, a bad cable or DI |
| | thin or hollow on a stereo pair | a polarity flip (`mixing-input`) |

The spectrogram is greyscale: brighter is louder. Silence is black; a held ring is a thin bright horizontal line.

## 3. Report and fix

Rank by severity: (1) safety: clipping, feedback, main peaks near 0; (2) gain structure; (3) tone and masking; (4) dynamics; (5) space and balance.

For each finding: what you saw (time, channel, frequency), the likely cause, the exact fix (addresses and values), and what the person should hear afterwards. Example:

> 1. **Ring at 2.5 kHz** from 0:42, a thin bright line in the main's spectrogram. Likely the pulpit wedge. Fix: bus 1 EQ band 3 `PEQ` 2500 Hz −4 dB Q 8. You should hear the "whistle" gone when the preacher steps back from the mic.

Show the fixes with `map_highlight`, ask before applying, then apply one fix at a time (or one batch for a group of similar strips: one change set every 10 s), and keep the list of what you changed.

## 4. Verify and roll back

Record the same passage again with the same settings and compare before and after side by side (clipped moments, the ring, the band that was too loud). If a fix didn't help, undo it (`osc-undo`) before trying the next.
