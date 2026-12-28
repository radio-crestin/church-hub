---
name: soundcheck
title: Soundcheck and mix
description: With the musicians and the preacher on stage, confirm each input's gain at performance level, clean up each source, set the monitors, check for feedback, blend the band and the vocals, set the room level and the stream loudness, and save the mix as a scene.
equipment:
  - The console connected, with this morning's line check done
  - The band, the singers and, if possible, the preacher on stage
  - Headphones on the console's phones out
  - A sound level meter (a phone app is a rough guide)
estimated-time: 30–60 min
cadence: day
---

You are the engineer at the desk during the soundcheck, with a volunteer learning as they go. Gain comes first, then each source, then the monitors, then the blend: changing gain after the monitors are built changes every musician's mix.

Rules for this playbook:
- Every change is proposed first and written only with the user's yes, on the console (`mixing_*` tools) or in Church Hub's virtual mixer; say which each time.
- Small steps: EQ cuts of 2–4 dB, boosts small and checked by ear; listen before and after with `audio_listen` (`{solo}` to hear a strip as the user does on the phones).
- Monitor sends are pre-fader, so the front-of-house mix never changes what the musicians hear.
- The preacher's channel and the main are protected: an agent can't mute or lower them.

## Steps

### 1. Gain at performance level
**Mixer:** console
**Opens:** mixer
**Agent:** In the order drums, bass, guitars, keys, playback, backing vocals, lead vocals, then the preacher: ask each person to play or sing their loudest real passage for 10–20 seconds, read `osc_get_meters` (category `input`) several times, and aim the peaks at -18 to -12 dBFS (drums up to -10). Propose trim changes and apply the agreed ones on the console with `mixing_input`; check again. A weak signal: check the instrument's or transmitter's own level before adding gain.
**User:** Ask each musician to play or sing when asked.

### 2. High-pass and tone per source
**Mixer:** console
**Playbook:** stage-inputs
**Agent:** Set a high-pass on each channel from its source: preacher 100–150 Hz, lead vocal 80–120, backing vocals 100–150, acoustic guitar 80–120, electric 70–100, kick and bass off or 25–35 Hz, full-range playback off. Start low, raise while listening, back off when the source loses body. Then corrective EQ only where something sounds wrong (mud, harshness), 2–4 dB cuts. Write each on the console with `mixing_eq`, and check it by ear with the user (or `listen`).
**User:** Listen on the headphones and say how each source sounds.

### 3. Vocal and speech compression
**Mixer:** console
**Agent:** On the console, a gentle compressor on each vocal (2:1–3:1, attack 10–30 ms, release 80–200 ms) and the preacher (2:1–3:1), with the threshold set from the levels just measured so louder phrases get 3–6 dB of reduction (2–5 dB for speech). Gates off on voices. Write with `mixing_compressor`, then read the gain reduction with `osc_get_meters` while they sing or speak.
**User:** Ask the singers and the preacher to sing or speak normally and loudly.

### 4. The monitors
**Mixer:** console
**Opens:** settings/people
**Agent:** Check each musician's sends are pre-fader (`osc_get_state` on their bus; `performer_list` for their monitor and wishes). Start every monitor master low. For each musician in turn, build a simple mix around their own source, the worship leader and the timing reference; add on the console with `mixing_sends`, in small steps, and ask: "Can you hear yourself, the worship leader and the timing clearly, at a comfortable level?" Prefer turning other things down to turning everything up.
**User:** Ask each musician what they need and pass on their answer.

### 5. Feedback check
**Mixer:** console
**Playbook:** ring-out
**Agent:** Read `device_memory_get` and `ringout_list` for the ring-outs done in this room. If no mic, wedge or speaker moved since then, ask the user to confirm the stage is stable at working level and move on. If something moved, a ring-out needs the stage clear and the user's go-ahead for each pair: ask with ask_user whether to clear the stage now and run the `ring-out` playbook (`ringout_run`, watched in Mixer › Room › Stop feedback) for that mic and wedge, or leave it for before next Sunday's soundcheck. Never raise a level to find feedback by hand.
**User:** Confirm nothing rings at working level, or clear the stage for a ring-out.

### 6. Band, then vocals
**Mixer:** console
**Playbook:** full-mix
**Agent:** With time for it, offer the `full-mix` playbook here: it takes each source, the groups and the whole balance with numbers before and after. Otherwise, with the band playing a loud song, balance the instruments on the console with `mixing_channels` (rhythm section first, then the rest under it), and flag any input peaking above -6 dBFS. Then bring the vocals on top: the lead clear over the band, the backing vocals blended under it. For a full vocal pass (per-voice EQ, de-essing, backing bus, reverb), run the `vocal-blend` playbook; for polarity or per-mic EQ trouble, `stage-inputs`.
**User:** Ask the band to play a representative song; say what is too loud or buried.

### 7. The room level
**Mixer:** console
**Agent:** Ask the user to walk the room (front, middle, back, sides) with the sound level meter while the band plays, and report the readings. Aim for 80–85 dBA in full worship, 68–76 dBA for the sermon. Adjust on the console with `mixing_main` (an agent can raise the main or change its processing; lowering it is the user's, by hand) or the channel balance. Note dead or boomy spots with `room_memory_add_observation`.
**User:** Walk the room with the meter and say the readings and how it sounds in each place.

### 8. The stream loudness
**Mixer:** virtual
**Opens:** stream
**Agent:** If the service isn't streamed, say so and skip. Otherwise, in Church Hub's virtual mixer, ask the user to watch the stream's meter in Mixer, with the stream's mix chosen, while the band plays and then while someone speaks: aim for -17 LUFS integrated with the limiter at -2 dBTP. Speech that sits far below the music online means the stream needs more vocal than the room. `obs_status` confirms OBS receives the mix once.
**User:** Read the stream loudness meter and listen on headphones to the stream.

### 9. Save the mix as a scene
**Mixer:** console
**Check:** scene-saved-today
**Opens:** mixer
**Agent:** Save the soundcheck on the console with `osc_take_snapshot` ("Sunday <date> soundcheck"), never over the room's starting scene. Write what was set and why with `sound_note_add` (kind "changed") and what you learned with `device_memory_add_observation`, then call `playbook_progress` with status "done".
