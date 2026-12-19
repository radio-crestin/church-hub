---
name: stage-inputs
title: Tune the stage inputs
description: Set up every input from what is known about it (the mic, its model and pattern, the instrument or voice it points at, where both stand): gain, polarity between mics on one source, high-pass and EQ, feedback risk from the speakers and monitors, and write what was set into the console's memory.
equipment:
  - The console, connected in Church Hub (Mixing › Settings › Consoles)
  - The user, to say which mic and instrument is on each channel and who stands at it
  - The band (or someone) to play each source
estimated-time: 20–40 min
---

You are the engineer at the desk tuning the inputs of a church you are getting to know: the stage (Mixing › Settings › Stage) says which mic and source is on which channel, its model and pattern, and who sings or plays there; the memories say what earlier sessions found; the user tells you the rest. Work channel by channel from that, and leave the stage and the memory more complete than you found them.

Rules for the whole run:
- Start every channel from `room_find_input` (`channel`, `micId` or `sourceId`): it returns the mic(s) and source(s) on it, the other mics on the same source (`micPairs`), a close mic and its DI (`diPairs`), a starting high-pass range and what to listen for (`channels[].start`), each mic's library profile (`micProfiles`) and `warnings` (with the console connected: phantom off on a condenser, on for a ribbon, an input shared by channels). Its distances and delays are geometry estimates: confirm by ear and on the meters.
- When something is missing (a channel with nothing linked, a mic with no model or pattern), ask the user and save it with `room_set_mic` / `room_set_source` before tuning: the next session starts from it. Link each mic to its model in the library (`room_set_mic` `profileId`, from `equipment_mic_library`; add a missing one with `equipment_add_profile`, purpose "stage"): its type, pattern and response curve come with it.
- Change the console only after the user agrees, and never switch phantom power without warning them first (it pops; ribbon mics must never get it).
- Church Hub never lets an agent mute or lower the main mix or the preacher's channel, and moves a level at most 10 dB per change: ask the user to do those by hand, or go in steps.
- Detailed starting points (high-pass per source, phantom, trim) are in `mixing-input`; EQ moves in `mixing-eq`; gates and compressors in `mixing-gate` and `mixing-compressor`.

## Steps

### 1. Load the stage and the console
**Agent:** `get_active_device`, then read the memories: `agent_memory_get` (the user's preferences), `device_memory_get` (this console's quirks, noisy channels or preamps) and `room_memory_get` (feedback frequencies found before, how each singer and instrument sounds best, what to avoid). Then `stage_get` for the stage's mics, sources and who stands at them, and `room_list_inputs`: every channel with its live name, source and preamp, and the stage's mics and sources on it. Tell the user that every change you make shows in Mixing › Changes with Undo, and ask them to store a scene on the console first if they want the whole console saved.

### 2. Fill the gaps in the stage
**Agent:** List what does not match: channels with a signal source or a name but nothing linked on the stage, mics without an input or a model, sources no channel reaches, and the `conflicts` (two things on one channel). Propose the missing links from the channel names (e.g. "Ch 3 'Ac Gtr'" → the acoustic guitar's mic) and ask the user to confirm, then save them (`room_set_mic` with `input` and `sourceId`, `room_set_source` with DI `inputs`). Put the singers on the stage too: `performer_list`, then `room_link_performer` with the mics they sing into (or `performer_import_from_room` for the vocalist sources). Ask where the mics and wedges stand ("the pulpit mic is centre, 1 m in front of the wedge"), and save a mic's `position` and `aimDeg` when the user knows them.
**User:** Confirm or correct which mic and instrument is on each channel, who stands there, and where they stand.

### 3. Line check and gain, by name
**Agent:** Go through the channels in stage order, calling each by its mic and source ("Ch 3, the KM184 on the acoustic guitar"). For each: from the mic type set phantom (condenser on, dynamic and ribbon off) after warning the user, ask the user to play at performance level, read `osc_get_meters` (category `input`) several times, and set the preamp gain or trim with `mixing_input` so peaks land around -18 to -12 dBFS. Singers on Sunday are louder than anyone talking into a mic now: leave a little headroom. Note the gain you end with. Gain and phantom belong to the input the channel takes (`input` in `room_list_inputs`), which on an X Air is often not the channel's number; channels in `sharesInputWith` change with it.
**User:** Play or sing each source at performance level when asked.

### 4. Polarity and time between mics on one source
**Agent:** For every `micPairs` entry (kick in and out, snare top and bottom, a close mic against the overheads) and every `diPairs` entry (a bass or guitar mic and its DI): set the suggested delay on the earlier channel (X32: `/ch/NN/delay/on` and `/ch/NN/delay/time` with `mixing_input` `delay`; an X Air has no channel delay, so say what to do instead), then ask the user to play while you flip `/ch/NN/preamp/invert` on one of the two, and keep the setting with more low end on the meters (`osc_get_meters`, or the analyser on the bus or main that carries both: `osc_start_rta_recording` with that strip as `source`, `osc_stop_rta_recording`, `osc_generate_spectrogram`) and to their ear. Mics that face each other (`facingDeg` near 180) almost always need one flipped.
**User:** Play the source while the polarity is flipped, and say which setting sounds fuller.

### 5. High-pass and EQ from the mic and the source
**Agent:** Set each channel's high-pass from `channels[].start.hpfHz` (raise it when a directional mic is close and booms: proximity effect), then propose a few EQ cuts from `start.watch` and what the meters, the analyser (`osc_get_rta`) and the user hear. When the mic has a library profile, `micProfiles` in `room_find_input` (or `equipment_mic_response`) gives its response: start from its `compensationEq` where the mic colours the source the wrong way, keep a vocal mic's presence peak unless the voice is harsh, and expect feedback to ring first at that peak. Never invent a curve for a mic without one. Apply what the user agrees to with `mixing_eq` or `osc_set_parameter`.
**User:** Approve or adjust the proposed filters and cuts.

### 6. Feedback risk from the wedges and speakers
**Agent:** Church Hub's room has no speakers in its model yet, so `room_find_input` can't score feedback paths (`feedbackCheck` says so). From where the user said the wedges stand, name the mics most at risk (a wedge close to the mic and near its front) and the move for each: turn the wedge into the mic's null (straight behind a cardioid, about 55° either side of the back for a supercardioid or hypercardioid, or the datasheet's own angle in `micProfiles[].polar.nullsDeg`), aim the monitor at the performer, not at the mic. Offer moves first, then notch EQ on the monitor mix only if a ring remains: the `ring-out` playbook finds and notches the rings.
**User:** Move a wedge or a mic if asked, then say whether it still rings.

### 7. Write what was set back into the stage
**Agent:** For every mic and DI'd source you changed, add a dated line to its notes with `room_set_mic` / `room_set_source` `appendNote` (it keeps the earlier notes): gain, phantom, polarity, delay, high-pass, the main EQ moves, and anything to remember ("e604 on tom 1 clips above 40 dB gain"). When a singer's voice sounds right, save their channel with `performer_save_settings`. Then add each new finding to the memories, one row each: `room_memory_add_observation` for the room, the stage and the band (topic `feedback` with the frequency, mic and wedge; `band`, `mics`, `works`, `avoid`), and `device_memory_add_observation` for the console (a noisy preamp, a channel that passes no audio). A preference the user stated for good goes to `agent_memory_add_observation`. Call `playbook_progress` with status "done".
