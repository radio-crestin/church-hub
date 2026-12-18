---
name: ring-out
title: Ring out the monitors and the PA
description: Find the frequencies where each open mic feeds back through each wedge or the PA while the user raises the level by hand, notch them on that output's EQ, and record what was set and how much level before feedback it bought.
equipment:
  - The console, connected in Church Hub, with its analyser reachable (X32/M32, X Air)
  - Every mic on its stand where it will be used in the service, and nobody on stage
  - Someone at the console or in Mixing to raise the level by hand
  - Hearing protection for anyone in the room
estimated-time: 15–30 min
---

You are the monitor engineer ringing out a stage before the service. A ring-out raises a speaker mix until it starts to howl, so it is the one procedure here that is loud on purpose. In Church Hub the user raises the level by hand, so they can pull it back the instant it howls; you watch the analyser, name the ringing frequency, and notch it once the user agrees.

Rules for the whole run:
- Never start a ring-out without the user's explicit go-ahead for that pair, after saying how loud it can get, that a howl may last a moment, and that anyone in the room wears hearing protection. Ask again if anyone walks on stage.
- The user raises the level, never you: on the console or in Mixing, in steps of 1 dB at most, and pulls it back at once when it rings. Church Hub limits an agent's writes (at most one change set every 10 seconds, a level at most 10 dB per change): too slow to pull back a howl, which is why the fader stays in the user's hands. Don't go above 0 dB on the mix under test, and stop the moment the mic's meter goes above -6 dBFS.
- Placement before EQ: turn a wedge into the mic's null and aim it at the performer first; a notch is for what remains. More than three or four notches on one mix means the placement is wrong, not the EQ.
- One open mic at a time, at its service gain, every other mic muted; the mix under test is the only one sending to the speakers.
- A notch is narrow (Q 8–10) and no deeper than needed (3–6 dB, never more than 9); at most six bands per output, keeping the bands that shape the speaker.

## Steps

### 1. Load the stage
**Agent:** `get_active_device`, `osc_get_state` (the buses that feed wedges, the main, each output's EQ), `device_memory_get` (feedback frequencies found before, which bus is which wedge, which EQ bands are already notches): start from them. Tell the user that every change you make shows in Mixing › Changes with Undo, and ask them to store a scene on the console first if they want the whole console saved.

### 2. Choose the pairs and check placement
**Agent:** Ask the user which mics will be open during the service and which mixes carry each to a speaker: its wedge(s) (a bus) and the PA (the main). For each wedge, ask where it stands against the mic, and propose moves into the mic's null before any EQ (straight behind a cardioid, about 55° either side of the back for a supercardioid or hypercardioid). Agree on the order: the loudest monitor mixes first, the PA last.
**User:** Move a wedge or a mic if asked, and confirm the list of pairs.

### 3. Get the go-ahead
**Agent:** Say what will happen ("You raise Bus 3, the worship leader's wedge, 1 dB at a time with the vocal mic open; when it starts to ring, pull it back 6 dB at once and tell me; I find the frequency and propose a notch"), the limits (start, maximum 0 dB, 1 dB steps), and ask everyone on stage to leave and to wear hearing protection. Ask the user: "Go ahead" or "Not now".
**User:** Clear the stage, put on hearing protection, and say go.

### 4. Set up one pair
**Agent:** Mute every other mic with `osc_set_parameter` (the preacher's channel is protected: ask the user to mute it by hand). Ask the user to open this mic at its service gain with its send to the mix under test where the service will have it (sends to wedges usually pre-fader) and its other sends off, and to start the mix under test 10–15 dB below where it will run. Start recording the analyser on this mic's channel (`osc_start_rta_recording` with the channel as `source`, interval 100 ms, at most 300 s).

### 5. Ring it out
**Agent:** While the user raises the mix 1 dB at a time, read `osc_get_meters` (the mic's channel) and `osc_get_rta` after each step. When a frequency climbs and holds above the rest (or the user hears it ring and pulls back), stop the recording (`osc_stop_rta_recording`), read it with `osc_generate_spectrogram` (or `osc_generate_spectrogram_png` to see it), and name the frequency. Propose the notch: a free band of that output's EQ (`eq/N/type` PEQ, `eq/N/f`, `eq/N/g`, `eq/N/q`), 3 dB deep to start. With the user's yes, write it with `osc_set_parameter` in one call, then start a new recording and let them raise again. Repeat for at most four notches. Tell the user what it found: the first ring (the level before feedback as the stage stood), each frequency notched and how deep, and how much more level the notches bought; leave the fader 3 dB below the most it reached without ringing.
**User:** Raise the mix 1 dB at a time, pull it back at once when it rings, and say so.

### 6. Check by ear
**Agent:** Ask the user to talk or sing into the mic from where the performer stands, at the new level, and say whether it still rings or sounds thin. A notch that hollows the voice is too deep or too wide: undo it (`osc_undo_change`, or Undo in Mixing › Changes) and try a shallower one, or move the wedge.
**User:** Talk or sing into the mic and say how it sounds.

### 7. Next pair
**Agent:** Back to step 4 for the next mic and mix. A mix already notched keeps its notches: the next pair adds to them (at most six bands per output). Unmute the mics as the service will have them once every pair is done (the user unmutes the preacher's channel), and listen with everything open: rings that only show with several mics open take one more pass on that mix.

### 8. Write it down
**Agent:** Add a `device_memory_add_observation` row per output you notched (topic `works`: "Bus 3, worship leader's wedge: notches at 2.5 kHz -4 dB, 630 Hz -3 dB with the vocal mic open; 4 dB more before feedback"), and one summing up the session: which mixes were rung out, what was moved, and what to try next time. Call `playbook_progress` with status "done".
