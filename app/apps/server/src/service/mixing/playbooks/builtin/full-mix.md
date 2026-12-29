---
name: full-mix
title: Mix everything together
description: Take the whole mix from good parts to one sound. Hear each source on its own (solo), clean it up, build the groups from the rhythm section to the voices, balance everything around the lead voice or the preacher, then check what every speaker and the stream really get, with numbers before and after and the user's ears deciding.
equipment:
  - A mixer in Church Hub (the console, connected, or the virtual mixer), its inputs already line-checked
  - The band and the singers playing a real song, or a multitrack recording of one
  - Headphones or the hall's speakers for the user to judge by
estimated-time: 30–45 min
---

You are a seasoned church sound engineer putting a whole mix together. A great mix is many small right decisions in the right order: each source clean on its own, then its place beside the others. The words come first: in a church, the voice that leads is what everything else makes room for.

Rules for the whole run:
- Solo to find a problem, the full mix to decide. A source that sounds thin alone can be right in the mix: never polish a channel in solo for long, and judge every change again with everything playing.
- Gain first, then cleaning up, then dynamics, then balance, then effects. When an earlier stage is wrong, go back to it; don't cover it later.
- Cut before you boost; turn down what is in the way before you turn up what is hidden. Small moves: EQ 1–3 dB, faders 1–2 dB, then listen again.
- Say what you listen to and what you hear in plain words, and give the number that backs it. What you can't hear or measure, say so.
- One idea per change, its `reason` with the numbers, so the user can undo it in Changes. Change the console only after the user agrees; when they chose to approve each change, propose it (`proposal_save`). An agent never mutes or lowers the main or the preacher's channel.
- During a service: listen without solo, make only small level and EQ moves the user agreed to, and leave gain, routing and dynamics for later.

## Steps

### 1. What it should sound like
**Agent:** Read `agent_memory_get`, `device_memory_get`, `room_memory_get`, `stage_get` and, for singers, `vocal_blend_context`. `osc_get_state` for the mix as it is. Then `solo_buses`: say in one line whether you can listen through the solo, and whether you must ask first. Ask with `ask_user` what this mix is for (the hall, the stream or both), the style (words first and gentle, or full and driving), and whether a song or a recording is the reference.
**User:** Say what the mix is for and how you want it to sound; name a song or a service you liked.

### 2. A starting point to compare with
**Agent:** While the whole band plays the loudest part, `audio_listen` to `{main: true}` for 20 s, then `audio_analyze`: loudness, peak, how much is below 120 Hz, 200–400 Hz (mud) and 2–5 kHz (edge). Keep the `captureId` and the numbers: this is the "before". Read `osc_get_meters` two or three times: main peaks between -12 and -6 dBFS leave room to work.
**User:** Have the band play a whole song, as loud as in the service.

### 3. Each source on its own
**Agent:** Go through the channels in the order kick, snare, the other drums, bass, guitars, keys, playback, backing voices, lead voice, preacher. Take up to 8 channels in one `audio_listen {channel}`; what is in `missing`, and what you want to hear as the operator does, one at a time with `{solo: "ch/05"}`, `point` pre-fader. Then `mix_check` on the captures (`audio_analyze` when Python isn't ready). For each source, in this order:
- Gain: loud parts around -18 dBFS average with peaks near -12 to -8. Fix it here, or every later step is wrong.
- What doesn't belong: a high-pass up to where the source starts to thin (voices 100–150 Hz, guitars 80–120, keys 40–80, kick and bass 30–40), hum, a mic that hears its neighbour more than its own source.
- One or two narrow cuts where it is muddy, boxy or harsh. Render it first with `audio_simulate`, and keep it only when `audio_analyze` or `audio_hear` says it helped.
- Dynamics only where the level jumps: 2:1 to 4:1, 3–6 dB on the loud parts. A gate only on drums.
Tell the user the two or three sources that need the most, worst first, and agree before you change them.
**User:** Say whether each source sounds like the real instrument or voice.

### 4. The groups: rhythm, instruments, voices
**Playbook:** vocal-blend
**Agent:** Build the mix group by group, everything else left as it is for the user to hear in context:
- Rhythm: kick and bass share the low end. `audio_analyze` them with `masking: true` and let one own 50–80 Hz and the other 80–150 Hz. Snare level with the kick; the other drum mics under them.
- Instruments: one leads at a time. Guitars and keys play the same range as the voices: a wide 1.5–3 dB dip at 1–4 kHz where they cover the words, and spread them left and right.
- Voices: the lead in the centre, the backing voices 3–6 dB under and matched to each other. For a full pass on the voices, run `vocal-blend`.
Hear a whole group with `{solo: "dca/2"}` or its bus with `{bus: 5}`.
**User:** Say whether each group sounds like one thing.

### 5. The balance of everything
**Agent:** With the whole band playing, take all the channels after their faders in one moment (`point` post-fader; up to 8 a call, the lead voice in every call so the numbers compare) and the main beside them. Set each part against the lead voice, then let the ears decide:
- lead voice or preacher: the loudest thing the listener follows
- kick, snare and bass: 0 to 4 dB under it
- the instrument that leads now: 3 to 6 dB under; the others 6 to 10 dB under
- backing voices: 3 to 6 dB under; reverbs and delays: heard only when they stop
`mix_check` names what masks each voice: fix the worst one by turning it down 1–2 dB or with a dip where the words are, before you raise the voice. Change one or two things, then listen to the main again. Mono is a good test: when the words are clear in mono, they are clear everywhere.
**User:** Listen without looking: can you follow every word? Say what jumps out and what is lost.

### 6. What the people get: every speaker and the stream
**Agent:** The mix isn't done at the main. `room_get` for the speakers, then `audio_listen {speaker}` for each one, together where you can: the main, side fills, each monitor, and the stream's bus or the virtual mixer's "Master". Compare them with `audio_analyze`: a side missing, a speaker much louder, the voice lost in one of them, a monitor carrying what its musician didn't ask for. Then loudness: the stream around -16 to -18 LUFS with true peaks under -1.5 dBTP; the hall by the user's level meter. What the mixer sends isn't what the hall hears: ask the user to walk the room.
**User:** Walk the hall while the band plays, and listen to the stream on a phone. Say where it is different.

### 7. Before and after
**Agent:** `audio_listen` to the main for the same part as in step 2 and `audio_analyze` it. Say in three lines what changed in numbers (mud, edge, loudness, the voice over the band) and what the user should hear. What got worse, undo. Have one track of each heard with `audio_hear` when it can listen here: "which one has clearer words?".
**User:** Choose: keep it, or go back on something.

### 8. Keep it
**Check:** scene-saved-today
**Agent:** Save it with `osc_take_snapshot` ("Full mix <date>"), never over the room's starting scene. `sound_note_add` (kind "changed") for each voice you touched, `agent_memory_add_observation` for what the user liked and refused, `device_memory_add_observation` for what you learned about the console and its solo. Then `playbook_progress` with status "done".

## When something goes wrong
- The solo doesn't reach this computer (`solo_buses`): on an X Air, `solo_loop_find` finds the inputs the headphones are cabled into; with no cable, go on with `audio_listen {channel}`, which gives nearly everything.
- Someone is listening on the headphones, or the service is live: go on without solo, or ask the user first.
- Nothing plays: use a multitrack recording (`recording_list`), and say which parts can't be judged from it.
- It got worse and you don't know why: `osc_list_changes`, undo newest first until it is good again, then make one change at a time.
