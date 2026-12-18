---
name: room-measurement
title: Measure the room and tune the speakers
description: Measure each speaker with a measurement mic at a few seats, analyse the room (response, modes, RT60, alignment), and apply the corrections the user agrees to, through the change log, then check them with a second measurement.
equipment:
  - The console, connected in Church Hub, with its USB audio on this computer
  - A measurement mic (e.g. Behringer ECM8000), an XLR cable and a stand
  - The room in Mixing › Settings › Rooms with its size, its speakers and the console output feeding each
  - Hearing protection for anyone in the room, and a quiet hall (no HVAC, nobody talking)
estimated-time: 30–60 min
---

You are the acoustician tuning the church's speakers. The measurement plays loud sweeps through one speaker at a time while the mic records, so the room must be empty of people who'd mind and everyone present wears hearing protection. Church Hub does the routing, the sweeps and the analysis; you explain what they show and propose changes, cheapest first, and only apply what the user agrees to.

Rules for the whole run:
- Never play a sweep without the user's explicit go-ahead, after saying how loud it gets. Ask again if anyone walks in.
- Placement and treatment before EQ. Never boost a deep, narrow dip: it is a cancellation (a mode null or a nearby wall), and a boost only burns headroom.
- Every console change is one change set in Mixing › Changes, with Undo; the routing a sweep needs is put back after each speaker.
- Load the `room-measure` know-how first: it has the details behind each step.

## Steps

### 1. The room
**Agent:** `room_get` (or `room_list` and `room_create` with its size), `room_memory_get` for what past sessions found. Check each speaker has a position and an output (`room_list_outputs`), and ask the user to confirm which output feeds which speaker. Optionally `room_predict_acoustics` to say what to expect (modes, first reflections, RT60 from the materials).
**User:** Confirm the speakers and their outputs, or fix them in Mixing › Settings › Rooms.

### 2. The measurement mic
**Agent:** `capture_list_setups`; if none fits, `capture_save_setup` (the mic, the console input it goes into, the computer's sound card for the console's USB audio). Say that phantom power will go on that input, then `capture_configure_mixer_input`.
**User:** Plug the mic into the agreed input (phantom off while plugging), put it on its stand at the first seat, capsule pointing at the ceiling, at seated ear height.

### 3. Level check
**Agent:** `capture_level_check` while the user talks or claps at the mic from about 1 m. Set the suggested gain with `capture_configure_mixer_input` `gainDb` until the verdict is ok.
**User:** Talk or clap at the mic when asked.

### 4. The mic positions
**Agent:** `room_set_mic_position` for the first seat (primary), and agree 3–5 more around the seating (≥ 1 m from walls, not at the hall's exact centre).
**User:** Say where the mic stands now.

### 5. Measure
**Agent:** Say what will happen (each speaker plays a sweep of a few seconds; nobody near a speaker; hearing protection) and get the go-ahead. `measure_speakers` with the setup, the mic position and the speakers (`level: "quiet"` if there are neighbours). Read each speaker's level and warnings, then ask the user to move the mic to the next position and call it again with the same `measurementId`.
**User:** Clear the room, put on hearing protection, say go; move the mic between positions.

### 6. Analyse and explain
**Agent:** `measure_analyze`, then `measure_get_results`. Explain per speaker its response against the target and the others' level; for the room, the peaks that stay at every seat (modes), the reverb time against what suits the room, and the alignment (don't trust delays marked unreliable). Propose moves and treatment first, then the corrections: the suggested EQ cuts, level, delay and polarity.
**User:** Look at the response in Mixing › Settings › Rooms › Acoustics (the EQ points can be dragged there) and say which changes to make.

### 7. Apply
**Agent:** `measure_apply_corrections` with `dryRun`, show the plans, and apply with `userAgreed: true` once the user agrees (their own EQ points as `override`, or they apply from the Acoustics tab). Hand over any manual steps (X Air delay and polarity: the speaker's DSP or amp).
**User:** Agree to the changes, or apply them from the Acoustics tab.

### 8. Verify
**Agent:** `measure_speakers` `kind: "verification"` at the same positions, `measure_analyze`, and say what improved and what didn't. If worse or the user doesn't like it, `measure_undo_corrections`.
**User:** Listen to speech and music through the speakers and say how it sounds.

### 9. Put back and write it down
**Agent:** `capture_restore_mixer_input` (say phantom goes off first). One `room_memory_add_observation` row per finding ("Boomy around 110 Hz at every seat: a length mode; −3 dB at 110 Hz Q 4 on the main helped"), and `playbook_progress` with status "done".
**User:** Unplug the mic once phantom is off.
