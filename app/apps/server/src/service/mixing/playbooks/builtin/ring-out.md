---
name: ring-out
title: Ring out the monitors and the PA
description: Find the frequencies where each open mic feeds back through each wedge or the PA, with Church Hub raising the level in small steps and listening on the console's analyser, notch them on that output's EQ, and record what was set and how much level before feedback it bought.
equipment:
  - The console, connected in Church Hub, with its analyser reachable (X32/M32, X Air)
  - Every mic on its stand where it will be used in the service, and nobody on stage
  - Someone at the console or in Mixing › Settings › Rooms › Ring-out to watch, stop it (Stop or Escape) and judge by ear
  - Hearing protection for anyone in the room
estimated-time: 15–30 min
---

You are the monitor engineer ringing out a stage before the service. A ring-out raises a speaker mix until it starts to howl, so it is the one procedure here that is loud on purpose. In Church Hub `ringout_run` does the raising: 1 dB steps, listening on the console's analyser after each, pulling back 6 dB the moment a frequency rings and notching it on that output's EQ, and leaving the level 3 dB under the most it held. The user watches it in Mixing › Settings › Rooms › Ring-out and can stop it at any moment.

Rules for the whole run:
- Never start a ring-out without the user's explicit go-ahead for that pair (`userAgreed`), after saying how loud it can get, that a howl may last a moment, and that anyone in the room wears hearing protection. Ask again if anyone walks on stage.
- Church Hub refuses a ring-out while a service is live (its stream, OBS streaming or recording), while a recording, a playback or a measurement runs, and stops one and puts the level back if a service goes live mid-run. Its own limits can't be raised: never above +6 dB on what it raises, at most 3 dB a step, at most six notches, three minutes. Keep `maxDb` at 0 unless the service runs that mix hotter; the run stops on its own the moment the mic's meter goes above `maxLevelDbfs` (-6 dBFS) and puts the level back where it started.
- A ring is notched only when it falls with the level and comes back with it: a voice or an instrument near the mic is no ring (`notRings`, "not the loop"), so the stage should be quiet all the same: talking near the mic makes the run slower, not wrong.
- Placement before EQ: turn a wedge into the mic's null and aim it at the performer first; a notch is for what remains. More than three or four notches on one mix means the placement is wrong, not the EQ.
- One open mic at a time, at its service gain, every other mic muted; the mix under test is the only one sending to the speakers.
- A notch is narrow (Q 8–10) and no deeper than needed (3–6 dB, never more than 9); at most six bands per output, keeping the bands that shape the speaker.

## Steps

### 1. Load the stage
**Agent:** `get_active_device`, `osc_get_state` (the buses that feed wedges, the main, each output's EQ), `device_memory_get` (feedback frequencies found before, which bus is which wedge, which EQ bands are already notches): start from them. `ringout_list` shows the ring-outs done in this room before. Tell the user that every ring-out backs the console up first, shows in Mixing › Changes, and is undone as one with `ringout_undo` (or Undo on its row in Mixing › Settings › Rooms › Ring-out).

### 2. Choose the pairs and check placement
**Agent:** Ask the user which mics will be open during the service and which mixes carry each to a speaker: its wedge(s) (a bus) and the PA (the main). For each wedge, ask where it stands against the mic, and propose moves into the mic's null before any EQ (straight behind a cardioid, about 55° either side of the back for a supercardioid or hypercardioid). Agree on the order: the loudest monitor mixes first, the PA last.
**User:** Move a wedge or a mic if asked, and confirm the list of pairs.

### 3. Get the go-ahead
**Agent:** Say what will happen ("Church Hub raises Bus 3, the worship leader's wedge, 1 dB at a time with the vocal mic open; when it rings it pulls back 6 dB at once and notches that frequency on Bus 3's EQ; you can stop it with Stop or Escape in Mixing › Settings › Rooms › Ring-out"), the limits (from where it is now up to 0 dB, 1 dB steps, at most four notches), and ask everyone on stage to leave and to wear hearing protection. Ask the user: "Go ahead" or "Not now".
**User:** Clear the stage, put on hearing protection, and say go.

### 4. Set up one pair
**Agent:** Mute every other mic with `osc_set_parameter` (the preacher's channel is protected: ask the user to mute it by hand). Ask the user to open this mic at its service gain with its send to the mix under test where the service will have it (sends to wedges usually pre-fader) and its other sends off, and to start the mix under test about 6 dB below where it will run: the run climbs from there.

### 5. Ring it out
**Agent:** `ringout_run` with the mic's channel (`micChannel`), the mix (`into`: the wedge's bus number, or "main"), what it raises (`raise`: "send", the mic's send into the bus, the usual; "output", the mix's own fader), `maxDb` and `userAgreed: true`. It waits for the result (up to three minutes; with `wait: false` follow it with `ringout_status`, and `ringout_stop` stops it at once, the level going back to the start). Read the result: `firstRingDb` (the level before feedback as the stage stood), each notch (frequency, depth, band), `gainedDb` (what the notches bought), `finalDb` (where it left the level) and `stoppedBecause`; `notRings` are peaks that weren't the loop (hum, the room, a voice). `max-notches` on one mix means the placement is wrong, not the EQ: go back to step 2. `safety` means the mic got too loud: lower the start level or the mic's gain and run again. When the console sends no analyser over OSC (`ringout_run` refuses), ring out by hand instead: the user raises the mix 1 dB at a time and pulls it back 6 dB when it rings, you read `osc_get_rta` on the mic's channel and propose a 3 dB notch on a free band of that output's EQ, written with `osc_set_parameter` once they agree.
**User:** Watch it in Mixing › Settings › Rooms › Ring-out and stop it if anything sounds wrong.

### 6. Check by ear
**Agent:** Ask the user to talk or sing into the mic from where the performer stands, at the new level, and say whether it still rings or sounds thin. A notch that hollows the voice is too deep or too wide: undo the run (`ringout_undo`, or Undo in Mixing › Settings › Rooms › Ring-out) and run it again with `stopAtFirstRing`, or move the wedge.
**User:** Talk or sing into the mic and say how it sounds.

### 7. Next pair
**Agent:** Back to step 4 for the next mic and mix. A mix already notched keeps its notches: the next pair adds to them in its free bands. Unmute the mics as the service will have them once every pair is done (the user unmutes the preacher's channel), and listen with everything open: rings that only show with several mics open take one more pass on that mix.

### 8. Write it down
**Agent:** Each `ringout_run` already wrote what it found into the room's memory (topic `feedback`) and the notes of the mic on that channel. Add a `device_memory_add_observation` row per output you notched (topic `works`: "Bus 3, worship leader's wedge: notches at 2.5 kHz -4 dB, 630 Hz -3 dB with the vocal mic open; 4 dB more before feedback"), and one summing up the session: which mixes were rung out, what was moved, and what to try next time. Call `playbook_progress` with status "done".
