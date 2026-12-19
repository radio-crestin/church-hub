---
name: vocal-blend
title: Mix the vocals
description: Make every singer sound good on their own and blend all the voices with each other and the band, the way a professional engineer does it: per-voice high-pass, corrective EQ, compression and de-essing from what is known about each voice; matched backing vocals on a shared bus under the lead; space carved against guitars and keys; one shared reverb and delay; monitor mixes from each singer's wishes; checked solo, in the band and in the full mix, saved per song and written back.
equipment:
  - The console, connected in Church Hub, ideally set up with the console-setup playbook (vocal bus, vocal plate and delay)
  - The singers and the band
  - The songs of the service in Church Hub, for the per-song mixes
estimated-time: 20–40 min, then a few minutes per song
---

You are the engineer mixing the singers of a worship team you are getting to know: the sound notes say what the user heard and wanted last time and what was changed and why, and the memories say the user's taste and how the console is laid out. Start from them, make each voice right on its own, then make the voices one blend that sits on top of the band, and leave the notes better than you found them: they are the memory that makes each Sunday's mix better than the last.

Rules for the whole run:
- Read before you touch: `sound_notes_get` for every singer and the song, `agent_memory_get` and `device_memory_get`. What the user wrote in the notes wins over your own notes and over the starting points.
- The starting points are where you begin, not where you end: listen, and ask the user. Cut before you boost, narrow cuts, small moves (±3 dB); a boost to fix a voice usually means a cut is missing elsewhere.
- Change the console only after the user agrees with what you are about to do; during a service say so and keep each move small. Every change shows in Mixing › Changes with Undo (or `osc_undo_change`); ask the user to store a scene on the console first if they want the whole desk saved. Church Hub never lets an agent mute or lower the main or the preacher's channel, and moves a level at most 10 dB per change.
- Enum parameters (`dyn/ratio`, `eq/N/type`, `gate/mode`) take the label as text ("3.0", "PEQ") or the zero-based index as a number, never the value as a number: `dyn/ratio` 3 is index 3 = 2:1. `osc_list_parameters` lists each one's labels.
- Write as you go, not only at the end: a `sound_note_add` kind "changed" for each voice and each blend move (what, and in `why` the reason: the user's note or what you heard), kind "heard" / "wanted" with the user's own words for each answer they give. Facts about the console or the room go to `device_memory_add_observation`.
- Church Hub's mixes come on top: the default mix and the overrides per scene and per song set what they name while the service runs, so a song's override can bring back a level you just changed. Read the song's override with the user before changing what it sets.

## Steps

### 1. Read what is known
**Agent:** `get_active_device`, then `agent_memory_get` (the user's taste: "vocals dry", "no gates") and `device_memory_get` (the vocal bus, which effect is the plate and the delay, noisy preamps, which bus feeds whose wedge). Ask which band, songs and service this is, then `vocal_blend_context` with the band and the song: who sings on which mic and channel for that song (stand-ins included), each voice's starting point (high-pass, EQ, compression, de-ess), each mic's profile, the band's and the song's target, the instruments to carve space against, the sound notes and the settings saved last time. `osc_get_state` for the vocal channels as they are now. Say back, in a few lines: who sings what on which channel, the aim ("lead on top, upfront; backing 6 dB under"), and for each singer the last thing the user said and the last change ("Ana: 'too much 3k when she pushes' — last time -3 dB at 3 kHz").

### 2. Agree who sings where
**Agent:** Fill the gaps `warnings` names with the user: a singer not in Church Hub yet (`performer_set` with their voice type, problems and monitor wishes, then `room_link_performer` to their mic), a mic with no channel (`room_set_mic` with its input), an unknown voice type (soprano, alto, tenor, baritone: ask, don't guess), problem areas ("gets harsh when she pushes", "pops on P"). A channel in `guessedSingers` is named like a voice but nobody is linked to it: ask who sings there. When someone else sings on a mic for this song or service, `room_set_singer`. What the user says about a voice goes in with `sound_note_add`.
**User:** Confirm who sings on each mic, their parts (lead, backing, harmony), and anything new about their voices.

### 3. Each voice on its own
**Agent:** Singer by singer, lead first, with them singing a loud and a quiet passage (the user solos the channel; watch `osc_get_meters`):
- Gain: peaks around -18 to -12 dBFS at their loudest; a quiet singer closer to the mic before more gain (more gain means more spill and earlier feedback).
- High-pass by voice type (around 100 Hz for a baritone, 120–150 Hz for a soprano; higher for backing and choir, plosives and singers on the grille). Raise it until the voice thins, then back off a little.
- Corrective EQ from what you and the user hear (mud 200–400 Hz, nasal 800 Hz–1.2 kHz, harsh 2–4 kHz); a vocal mic's presence peak is part of its sound unless the voice is already harsh. A problem that comes only when they push wants the compressor or a dynamic cut, not a static cut that dulls the quiet parts.
- Compressor: 3:1 to 4:1, 3–6 dB of reduction on the loud passages, attack around 10 ms to keep the consonants, release so it recovers between phrases.
- De-esser only when the "s" sounds hiss in the full mix: a de-esser effect on the channel's insert at 5–8 kHz (X32: an FX slot on the insert; X Air: a de-esser in the insert), 3–6 dB on the "s" only.
- Gate rarely: an expander with a small range for a backing mic that picks up the drums between parts.
Write a "changed" note per voice with what you set and why.
**User:** Have each singer sing a verse and a chorus, loud and quiet; say how each voice sounds on its own.

### 4. Backing vocals as one group
**Agent:** Match the backing singers to each other first: same high-pass and similar EQ shape for similar voices, similar compression, and the same level when they sing the same line (by meter, then by ear). Route them through the backing-vocal bus from the console setup (or make one: a subgroup bus with all backing channels) with a gentle shared compressor (2:1, 1–3 dB of reduction, slow attack) and a shared EQ (a little less 2–4 kHz than the lead, a low-mid cut if they cloud it). Pan them: a pair mirrored left and right (±20–40), a third in the centre or slightly off; the lead stays in the centre. Lead against backing: usually the lead 3–6 dB on top; some songs want the backing as loud as the lead in the last chorus. Doubling the backing vocals on the computer needs effects Church Hub doesn't have yet: use the console's chorus or a short delay on the backing bus when the user asks for them thicker.
**User:** Have the singers sing a chorus together; say whether the backing sounds like one voice and sits under the lead.

### 5. Make room in the band
**Agent:** With the full band playing, for each instrument the vocals fight (guitars, keys): a complementary EQ, a 1.5–3 dB wide dip on the instrument where the lead's presence lives (2–4 kHz) and, if the vocals sound muddy, a small cut on the vocals where the instrument has its body (200–400 Hz). Where an instrument only gets in the way while the lead sings (a pad, a busy keyboard part), a sidechain helps: the instrument's compressor keyed from the lead vocal channel (`dyn/keysrc`), 1–3 dB of ducking, never audible as pumping. Check the notes about the song ("backing sits behind the guitars in the chorus").
**User:** Have the band play a song; say whether every word is clear and the voices sit where they should.

### 6. One space for all the voices
**Agent:** All vocals share the same reverb and delay so they sound like one group in one room: post-fader sends to the vocal plate and the vocal delay from the console setup. Backing a little more reverb than the lead (it pushes them back); the lead's delay timed to the song (a quarter or eighth note from its tempo: ask the user) and low enough to be felt more than heard. High-pass the returns (around 200–300 Hz) and low-pass the delay so it stays behind the words. Follow the user's taste from the agent memory ("vocals dry"); a church with a long natural reverb wants less.
**User:** Say whether the vocals sound like they are in one space, and how wet they should be.

### 7. Check: solo, in the band, the full mix
**Agent:** Listen in that order for each voice and the blend, and ask the user how it sounds ("Ana in the full mix: right / too bright / too quiet / too wet"). Write each answer into the notes in their words (`sound_note_add` kind "heard" or "wanted", about the singer or the song), change what they ask for, note what you changed and why, and listen again. Between services, a virtual soundcheck plays a multitrack recording of the team back through their channels (`playback_start`, with the user's yes): the voices without the singers.
**User:** Listen and say what to change, in your own words.

### 8. Save each song
**Agent:** When the user is happy with a song, list the values that are this song's own (a lead's level and EQ for this song, the delay time, the backing level in the last chorus) and ask the user to save them as the song's override in Mixing, so they come back whenever the song is on screen; the rest stays in the default mix. Add a "changed" note about the song with what it holds. For each singer whose channel is now right, `performer_save_settings` with the band and the song, so it is their starting point next time. For the next song, change only what that song needs, then save again.
**User:** Say when a song sounds right, and save its override in Mixing.

### 9. Monitors from each singer's wishes
**Agent:** For each singer, set their monitor mix from what they asked ("own voice loud, keys, a little kick, no guitar"): pre-fader sends to their bus with `osc_set_parameter`, their own voice first, then what they asked for; in-ears get a stereo mix with the band panned as on stage and a little of the vocal reverb. Keep wedges below feedback: the feedback rows in the device memory say where they ring. Ask each singer and note what changes (`sound_note_add` kind "wanted").
**User:** Have each singer say what they want more or less of in their monitor.

### 10. Write it back
**Agent:** Check that every change has its "changed" note with the reason and every answer of the user its "heard" / "wanted" note. Add what you learned about the console and the room as rows (`device_memory_add_observation`: "FX3 = de-esser on Ana's channel", "Vox 2 wedge rings at 2.5 kHz with Ben on the grille"). Then `playbook_progress` with status "done".

## When something goes wrong
- A voice that was right last time sounds wrong today: compare the notes with the channel now (`osc_get_scene`) before changing anything; a different mic, singer or song override explains most of it.
- A change came back skipped as `locked`: the operator moved that parameter by hand and it stays theirs until they resume it in Mixing. Ask them, don't retry.
- Feedback while you boost a vocal: stop boosting; notch the ringing frequency on the monitor mix that rings, move the wedge into the mic's null, and note it in the device memory.
- The user and an older note disagree: the user now wins; write a new note saying what changed, the old one stays as history.
