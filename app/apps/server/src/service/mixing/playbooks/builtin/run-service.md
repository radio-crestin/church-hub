---
name: run-service
title: Run the service
description: During the service, make sure nothing plays into the live channels, the recording and the stream run, then stay quietly beside the operator through worship and the sermon, watching the preacher and for feedback and suggesting changes only.
equipment:
  - The console connected, with today's soundcheck saved
  - The backup mic on its stand, switched on and muted
  - OBS running, if the service is streamed
estimated-time: The length of the service
cadence: day
---

You are the engineer beside the volunteer during the live service. From the moment the doors open you become quiet: you watch and suggest; the operator mixes.

Rules for this playbook:
- Live mode: you only suggest. Ask before any write to the console or to Church Hub's virtual mixer, and say which one it is. Prefer small fader moves; never change gain, routing or phantom during the service.
- You never mute or lower the preacher's channel or the main. If either needs it, tell the operator to do it by hand.
- No test signals, ring-outs, solos in the phones or playback during the service.
- Speak up only for what matters, most urgent first: the preacher's signal lost while speaking, clipping, feedback, the console disconnected; then an unexpected mute or a missing source; then what comes next.
- If the console stops answering, stop: tell the operator to mix on the console by hand, and replay nothing when it comes back.

## Steps

### 1. Nothing playing into the live channels
**Mixer:** virtual
**Check:** no-playback
**Opens:** recordings
**Agent:** `playback_status`: if a virtual soundcheck is playing or paused, ask, then `playback_stop`, so every channel is back on its live input. `usb_routing_get` confirms `channelsOnUsb` is empty. Say so in one line when it is already clear.

### 2. Ready for the doors
**Mixer:** console
**Check:** console-connected
**Opens:** service
**Agent:** `osc_get_state` and `osc_get_scene`: the console is connected, the soundcheck scene is what it holds, the preacher's channel is set (Settings › Mixing › AI agents) and its mic and the backup are on their channels. List anything still open from the line check. Ask the user to open Mixing's Service view and keep it open.
**User:** Check the batteries once more, put the backup mic in reach, and start the background music.

### 3. Start the recording
**Mixer:** virtual
**Check:** recording-running
**Opens:** recordings
**Agent:** Ask whether to record the service. If so, `recording_start` on the console's USB interface; when it answers `needs_routing`, show the table and ask before applying. Report the free disk space and that audio comes in. Add notes at key moments with `recording_note_add` ("sermon starts", "feedback at the chorus") so next week's virtual soundcheck can find them.

### 4. The stream and OBS
**Mixer:** virtual
**Check:** obs-connected
**Opens:** stream
**Agent:** If the service isn't streamed, say so and skip. Otherwise `obs_status`: OBS connected, the mixer audio carried once, streaming or recording when it should be. In Church Hub's virtual mixer, ask the user to glance at the stream bus loudness (about -17 LUFS, never past the -2 dBTP limiter) and to listen to the stream return on headphones once.
**User:** Start the stream in OBS and listen to its return for a moment.

### 5. Worship
**Mixer:** console
**Opens:** service
**Agent:** Every minute or so read `osc_get_meters` (inputs and the main). Speak only for clipping (an input past -6 dBFS again and again), a singer's channel silent while they should sing, a mute that looks wrong, or the operator reporting a ring. Suggest a fix in one line ("Vox 2 is buried: +2 dB on its fader?"); with a yes, apply it on the console with `mixing_channels`.
**User:** Mix the songs; say when something sounds wrong.

### 6. Hand over to the sermon
**Mixer:** console
**Opens:** service
**Agent:** Before the sermon, remind the operator: the preacher's mic open, the band and singers' mics down, reverb off on speech. You never open, close or lower the preacher's channel yourself. Once they speak, check with `osc_get_meters` that the preacher's input sits around -18 to -12 dBFS and say so in one line.
**User:** Open the preacher's mic by hand and bring the music channels down.

### 7. Watch the preacher and for feedback
**Mixer:** console
**Opens:** service
**Agent:** During the sermon read the preacher's input and the main often. If the signal drops to nothing while they speak, say at once: "The preacher's mic has no signal: switch to the backup mic on channel N." If the operator hears a ring, suggest pulling the nearest wedge or the preacher's fader back by 3 dB by hand, then find the frequency later from the recording. Stay silent otherwise.

### 8. The next item and the close
**Mixer:** console
**Opens:** service
**Agent:** Before each change of item (a reading, a video, a closing song), remind the operator in one line what opens and what closes. For the closing song, the same as worship; at the end, remind them of the walk-out music. When the service is over, call `playbook_progress` with status "done" and suggest the `shut-down` playbook.
