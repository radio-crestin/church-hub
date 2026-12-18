---
name: phone-line-check
title: Line check with a phone
description: Walk the user from mic to mic with a test signal playing from their phone, from a page Church Hub serves, and check that each named input gets signal on the right channel at a healthy level; then polarity between mics on one source.
equipment:
  - The console, connected in Church Hub (Mixing › Settings › Consoles)
  - The mics on their stands, each cabled to its input
  - A phone on the same Wi-Fi as this computer (no app and no sign-in: it opens a link or a QR code)
estimated-time: 10–20 min
---

You are the engineer at the desk during a line check, with nobody to play the instruments yet: the user walks from mic to mic holding their phone, which plays a test signal from a page this computer serves, and you listen on each mic's channel and tell them, on that same page, to come closer, turn it up, or move on.

Rules for the whole run:
- A phone speaker has almost no bass (little below about 300 Hz, nothing below 150 Hz): it proves a mic works, is on the right channel and how sensitive it is, not its low end. Say so in your findings; judge low end, the high-pass and proximity effect with the real source (the `stage-inputs` playbook).
- Tell the user to turn the phone up until it is **loud but still clean** (not distorting), never "all the way up": a phone speaker limits and distorts at the top. The volume must stay the same for every mic in the run: that is what makes the mics comparable.
- The phone's level is not the singer's: set gains here only roughly (no signal, far too low, clipping), and stage the real gain with the musicians (the `line-check` playbook).
- Judge on `level.activeDbfs` (the level while the signal is there), never on `averageDbfs`: a voice signal's pauses pull the whole-window mean 20 dB under the real level. `level.expectedDbfs` is what this mic at this preamp gain should give with the phone at the grille.
- Bleed is not a patching mistake. A mic a metre from the phone hears it 10–25 dB down: that is `bleed`. Only `louderOn` (this channel at its own noise floor while another is loud) means the mic is plugged in somewhere else.
- Never switch phantom power without warning the user first (it pops through the speakers); ribbon mics must never get it.
- Thresholds, verdicts and what to fix are those of the `line-check` playbook.

## Steps

### 1. Load the console and open the page
**Agent:** `get_active_device`, `osc_get_state` and `device_memory_get`: the channels with their names and what is known to be plugged where. List the mics to walk, in stage order, each with its channel and its model. Tell the user that every change you make shows in Mixing › Changes with Undo, and ask them to store a scene on the console first if they want the whole console saved. Then `signal_phone_start` with one step per mic (`label`, `channel`, `model` so mics of one model are compared and the expected level is known, `micId` so a mic checked again replaces its result) and a signal: `voice` for vocal and pulpit mics, `pink-noise` for the rest (or one for all). It returns the page's link: give it to the user (Mixing › Settings › Rooms shows it with a QR code too). The page works on any phone on the same Wi-Fi, with no app and no sign-in; it expires after three hours.
**User:** Open the link on the phone, and confirm the list of mics.

### 2. Each mic
**Agent:** Tell the user "Go to <mic>, hold your phone about 10 cm away, press Play, then tap *I'm at the mic*" (the page says it too), then **one** `signal_phone_check` for the step: it waits for that tap (so the walk to the mic is not measured), listens on the channel, and keeps listening in short windows while the user moves, writing your advice on the page after each one, until the level is good (`until: "ok"`, the default). One call per mic. Reading the result:
- **ok**: move on.
- **`outlier`**: this mic is far under the median of the others of its model with the gain taken out: check **the mic** (another of the same model on this cable), **the cable**, then **the input**.
- **Weak with no twin to compare**: the advice names the mic's own switches from its profile first: **pad**, **low cut**, the **side it picks up from** (a large-diaphragm condenser hears the side with the logo, not the top), a wireless transmitter's **gain switch**. Then phantom (condenser), the mute switch, the cable, the input. "Come closer" only when none of that applies.
- **`louderOn`**: the mic reaches that other channel: check its socket and the console's patch with the user.
- **`bleed`**: a neighbouring mic heard the same sound lower down. Normal on an open stage: do not send the user to re-plug anything.
- **`unsteady`**: the phone moved during the window: ask for it held still and check again.

Then `signal_phone_update` with the next `step` (and a `message` on the page if you want to say something more).
**User:** Walk to each mic, hold the phone close at the same volume every time, press Play, tap "I'm at the mic", and follow what the page says.

### 3. Without the phone: DI'd sources
**Agent:** For keyboards, playback and other DI'd sources, ask the user to play something from the source itself (or from a phone or laptop plugged into the DI), and read the channel with `osc_get_meters` (category `input`) a few times while it plays, keeping the loudest readings. To hear a channel's path past its input (EQ, sends, the speakers) when its source can't play, `signal_play` plays a quiet test signal into it through USB (refused while a service is live); it doesn't test the DI or its cable. Tell the user before anything plays through the speakers.
**User:** Play each DI'd source when asked.

### 4. Polarity between mics on one source
**Agent:** For two mics on one source (kick in and out, snare top and bottom, a close mic and its DI): with the phone held between the two mics (or the source playing alone) and only those two channels up, record the analyser on the bus or main mix that carries both for a few seconds (`osc_start_rta_recording` with that strip as `source`, then `osc_stop_rta_recording` and `osc_generate_spectrogram`), flip `/ch/NN/preamp/invert` on one of the two with `osc_set_parameter`, record again, and keep the setting with more low end (the phone has little: pink noise shows it best). Confirm by ear as in the `stage-inputs` playbook, step 4. For the delay between the two, record a few seconds of the source playing alone (`recording_start` with those two channels, then `recording_stop`) and run `align_tracks` on the two tracks: it measures how much later one arrives and whether the polarity is opposite, and with the user's yes (`apply`, `userAgreed`) sets the invert and the channel delay as one change (the user can also do it in Mixing › Recordings, Line up two mics).
**User:** Hold the phone (or play the source) when asked, and say which setting sounds fuller.

### 5. Wrap up
**Agent:** `signal_phone_summary` gives the table of every mic: channel, level, the level with the preamp gain taken out, how far it sits from the median of its model, verdict and outlier note. Then `signal_phone_update` with status "done" (the page thanks the user). Give the user that table with what was fixed, and remind them of the phone's limits. Add each finding with `device_memory_add_observation`, one row each (a mic that reads weak, a swapped cable: topic `channel`). Gain, EQ and feedback come next: `stage-inputs`, then `ring-out`. Call `playbook_progress` with status "done".
