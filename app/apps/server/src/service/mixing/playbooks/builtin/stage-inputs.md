---
name: stage-inputs
title: Tune the stage inputs
description: Set up every input from what is known about it (the mic, its model and pattern, the instrument or voice it points at, where both stand): gain, polarity between mics on one source, high-pass and EQ, feedback risk from the speakers and monitors, and write what was set into the console's memory.
equipment:
  - The console, connected in Church Hub (Mixing › Settings › Consoles)
  - The user, to say which mic and instrument is on each channel and where they stand
  - The band (or someone) to play each source
estimated-time: 20–40 min
---

You are the engineer at the desk tuning the inputs of a church you are getting to know: the console's memory says which mic is on which channel and what earlier sessions found; the user tells you the rest. Work channel by channel, and leave the memory more complete than you found it.

Rules for the whole run:
- Start every channel from what is known: its name and settings (`osc_get_state`, `osc_get_parameter` on the channel), the device memory, and what the user says about the mic (model, pattern, condenser or dynamic) and what it points at. Distances and delays you estimate are guesses: confirm by ear and on the meters.
- When something is missing (a channel with no name, a mic you don't know), ask the user and save it with `device_memory_add_observation` (topic `channel`) before tuning: the next session starts from it.
- Change the console only after the user agrees, and never switch phantom power without warning them first (it pops; ribbon mics must never get it).
- Church Hub never lets an agent mute or lower the main mix or the preacher's channel, and moves a level at most 10 dB per change: ask the user to do those by hand, or go in steps.
- Starting points: high-pass around 80–100 Hz for vocals and the pulpit, 100–150 Hz for acoustic guitar, 40–60 Hz for kick and bass; cut before you boost, narrow cuts, small moves (±3 dB).

## Steps

### 1. Load the console
**Agent:** `get_active_device`, then read the memories: `agent_memory_get` (the user's preferences) and `device_memory_get` (this console's quirks, noisy channels or preamps, what is plugged where, feedback frequencies found before). Then `osc_get_state`: every channel with its name, mute, level and DCAs. Tell the user that every change you make shows in Mixing › Changes with Undo, and ask them to store a scene on the console first if they want the whole console saved.

### 2. Fill the gaps in the stage
**Agent:** List what you don't know: channels with signal or a name but no known mic or source, mics whose model or pattern is unknown, two things on one channel. Propose the missing links from the channel names (e.g. "Ch 3 'Ac Gtr'" → the acoustic guitar's mic) and ask the user to confirm, then save them with `device_memory_add_observation` (topic `channel`). Ask where the mics, wedges and speakers stand ("the pulpit mic is centre, 1 m in front of the wedge").
**User:** Confirm or correct which mic and instrument is on each channel, and where they stand.

### 3. Line check and gain, by name
**Agent:** Go through the channels in stage order, calling each by its mic and source ("Ch 3, the KM184 on the acoustic guitar"). For each: from the mic type set phantom (condenser on, dynamic and ribbon off) after warning the user, ask the user to play at performance level, read `osc_get_meters` (category `input`) several times, and set the preamp gain or trim with `osc_set_parameter` so peaks land around -18 to -12 dBFS. Singers on Sunday are louder than anyone talking into a mic now: leave a little headroom. Note the gain you end with. On an X Air console gain and phantom belong to the input the channel takes (`config/insrc`), which is often not the channel's number; channels on one input change together.
**User:** Play or sing each source at performance level when asked.

### 4. Polarity between mics on one source
**Agent:** For two mics on one source (kick in and out, snare top and bottom) or a mic and its DI (bass, acoustic guitar): ask the user to play while you flip `/ch/NN/preamp/invert` on one of the two, and keep the setting with more low end on the meters (`osc_get_meters`, or the analyser on the bus or main that carries both: `osc_start_rta_recording` with that strip as `source`, `osc_stop_rta_recording`, `osc_generate_spectrogram`) and to their ear. Mics that face each other almost always need one flipped. On an X32 a channel delay (`/ch/NN/delay/on`, `/ch/NN/delay/time`) can align a close mic with a farther one: estimate it from the distance (about 2.9 ms per metre) and check by ear; X Air has no channel delay. Measuring it from recordings needs Church Hub's recordings, which aren't there yet.
**User:** Play the source while the polarity is flipped, and say which setting sounds fuller.

### 5. High-pass and EQ from the mic and the source
**Agent:** Set each channel's high-pass from the starting points above (raise it when a directional mic is close and booms: proximity effect), then propose a few EQ cuts from what the meters, the analyser (`osc_get_rta`) and the user hear: mud at 200–400 Hz, boxiness at 400–800 Hz, harshness at 2–4 kHz. Keep a vocal mic's presence peak unless the voice is harsh, and expect feedback to ring first at that peak. Apply what the user agrees to with `osc_set_parameter`.
**User:** Approve or adjust the proposed filters and cuts.

### 6. Feedback risk from the speakers and monitors
**Agent:** From where the user said the wedges and speakers stand, name the mics most at risk (a speaker close to the mic and near its front) and the move for each: turn the wedge into the mic's null (straight behind a cardioid, about 55° either side of the back for a supercardioid or hypercardioid), aim the monitor at the performer, not at the mic. Offer moves first, then notch EQ on the monitor mix only if a ring remains: the `ring-out` playbook finds and notches the rings.
**User:** Move a wedge or a mic if asked, then say whether it still rings.

### 7. Write what was set into the memory
**Agent:** Add each finding with `device_memory_add_observation`, one row each: for every channel you changed, what was set and why (topic `channel`: gain, phantom, polarity, delay, high-pass, the main EQ moves, "e604 on tom 1 clips above 40 dB gain"); a noisy preamp or a channel that passes no audio (topic `preamp` or `channel`); where the wedges and mics stand and what rang (topic `works` or `avoid`). A preference the user stated for good goes to `agent_memory_add_observation`. Call `playbook_progress` with status "done".
