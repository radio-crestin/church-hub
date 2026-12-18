---
name: phone-line-check
title: Line check with a phone
description: Walk the user from mic to mic with a test signal playing from their phone, and check that each named input gets signal on the right channel at a healthy level; then polarity between mics on one source.
equipment:
  - The console, connected in Church Hub (Mixing › Settings › Consoles)
  - The mics on their stands, each cabled to its input
  - A phone that can play a voice recording or pink noise (any test-tone app or a video)
estimated-time: 10–20 min
---

You are the engineer at the desk during a line check, with nobody to play the instruments yet: the user walks from mic to mic holding their phone, which plays a test signal, and you read each mic's channel and tell them, in the chat, to come closer, turn it up, or move on.

Rules for the whole run:
- A phone speaker has almost no bass (little below about 300 Hz, nothing below 150 Hz): it proves a mic works, is on the right channel and how sensitive it is, not its low end. Say so in your findings; judge low end, the high-pass and proximity effect with the real source (the `stage-inputs` playbook).
- Tell the user to turn the phone up until it is **loud but still clean** (not distorting), never "all the way up": a phone speaker limits and distorts at the top. The volume must stay the same for every mic in the run: that is what makes the mics comparable.
- The phone's level is not the singer's: set gains here only roughly (no signal, far too low, clipping), and stage the real gain with the musicians (the `line-check` playbook).
- Judge the level while the signal plays, never an average over the pauses of a voice recording: read `osc_get_meters` (category `input`) several times while it plays and keep the loudest readings.
- Bleed is not a patching mistake. A mic a metre from the phone hears it 10–25 dB down: that is bleed. Only a channel at its own noise floor while another channel is loud means the mic is plugged in somewhere else.
- Never switch phantom power without warning the user first (it pops through the speakers); ribbon mics must never get it.
- Thresholds, verdicts and what to fix are those of the `line-check` playbook.

## Steps

### 1. Load the console and agree on the mics
**Agent:** `get_active_device`, `osc_get_state` and `device_memory_get`: the channels with their names and what is known to be plugged where. List the mics to walk, in stage order, each with its channel and its preamp gain now (`osc_get_parameter` on the channel's `preamp` or its input's `headamp`), so mics of one model can be compared with the gain taken out. Tell the user that every change you make shows in Mixing › Changes with Undo, and ask them to store a scene on the console first if they want the whole console saved. Suggest the signal: a voice recording for vocal and pulpit mics, pink noise for the rest.
**User:** Confirm the list of mics, and have the phone ready with the signal.

### 2. Each mic
**Agent:** Tell the user "Go to <mic>, hold your phone about 10 cm away, press Play, then tell me you are there", and wait for their answer before reading anything (so their walk to the mic is not measured). Then read `osc_get_meters` (category `input`) a few times, for every channel, not only this one:
- **Good level on this channel**: note it and move on.
- **Weak, with other mics of the same model to compare**: far under the others with the gain taken out means check **the mic** (another of the same model on this cable), **the cable**, then **the input**.
- **Weak with nothing to compare**: ask about the mic's own switches first: **pad**, **low cut**, the **side it picks up from** (a large-diaphragm condenser hears the side with the logo, not the top), a wireless transmitter's **gain switch**. Then phantom (condenser), the mute switch, the cable, the input. "Come closer" only when none of that applies.
- **Silent here, loud on another channel**: the mic reaches the other channel: check its socket and the console's patch with the user.
- **A neighbouring channel a little lower**: bleed. Normal on an open stage: do not send the user to re-plug anything.
- **Readings jumping around**: the phone moved; ask for it held still and read again.
**User:** Walk to each mic, hold the phone close at the same volume every time, press Play, say when you are there, and follow the advice in the chat.

### 3. Without the phone: DI'd sources
**Agent:** For keyboards, playback and other DI'd sources, ask the user to play something from the source itself (or from a phone or laptop plugged into the DI), and read the channel the same way. Church Hub can't play test signals into the channels yet: everything that plays comes from the user. Tell the user before anything plays through the speakers.
**User:** Play each DI'd source when asked.

### 4. Polarity between mics on one source
**Agent:** For two mics on one source (kick in and out, snare top and bottom, a close mic and its DI): with the phone held between the two mics (or the source playing alone) and only those two channels up, record the analyser on the bus or main mix that carries both for a few seconds (`osc_start_rta_recording` with that strip as `source`, then `osc_stop_rta_recording` and `osc_generate_spectrogram`), flip `/ch/NN/preamp/invert` on one of the two with `osc_set_parameter`, record again, and keep the setting with more low end (the phone has little: pink noise shows it best). Confirm by ear as in the `stage-inputs` playbook, step 4. Measuring the delay between the two needs recordings, which Church Hub doesn't have yet: say so and leave the delay alone.
**User:** Hold the phone (or play the source) when asked, and say which setting sounds fuller.

### 5. Wrap up
**Agent:** Give the user a table of every mic: channel, level, the level with the preamp gain taken out, how far it sits from the others of its model, verdict, and what was fixed; remind them of the phone's limits. Add each finding with `device_memory_add_observation`, one row each (a mic that reads weak, a swapped cable: topic `channel`). Gain, EQ and feedback come next: `stage-inputs`, then `ring-out`. Call `playbook_progress` with status "done".
