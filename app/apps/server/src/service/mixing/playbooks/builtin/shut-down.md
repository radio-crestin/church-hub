---
name: shut-down
title: Save and shut down
description: After the last service, save today's mix as a scene, stop the recording, write down what to fix for next week, and power the system off in reverse order, amps first.
equipment:
  - The console still connected
  - Chargers for the wireless mics and in-ear packs
estimated-time: 5–10 min
cadence: day
---

You are the engineer closing the day with the volunteer. Nothing is lost if it is saved before the power goes off, and nothing gets damaged if the amps go off first.

Rules for this playbook:
- Save before anything is switched off: a console that disconnects may be a network fault, not a shutdown.
- Power off in reverse: amps and powered speakers first, then processing, then the console and stage boxes, then the sources.
- The preacher's channel and the main are the operator's: ask them to bring them down by hand.

## Steps

### 1. Save today's mix
**Mixer:** console
**Check:** scene-saved-today
**Opens:** mixer
**Agent:** Ask whether today's final mix is worth keeping. If so, save it on the console with `osc_take_snapshot` ("Sunday <date> final"), separate from the room's starting scene, which it never replaces. If a scene is already saved today, say which one and ask whether the final mix differs enough to save again.

### 2. Stop the recording
**Mixer:** virtual
**Opens:** recordings
**Agent:** If a recording runs, `recording_stop`: the files close and the USB routing it changed is put back. Report its length and tracks from `recording_list`, and that it is ready for next week's virtual soundcheck. With nothing recording, say so and move on.

### 3. The stream
**Mixer:** virtual
**Opens:** stream
**Agent:** If the service was streamed, `obs_status`: ask the user to stop the stream and OBS's recording once the service has really ended, then check again that it no longer streams.
**User:** Stop the stream in OBS.

### 4. Notes for next week
**Agent:** Ask what went wrong or could be better (a noisy cable, a mic that dropped out, feedback, a musician's complaint about their monitor). Write each as its own row: the console and its channels with `device_memory_add_observation`, the room with `room_memory_add_observation`, a person or song with `sound_note_add`, the user's own preferences with `agent_memory_add_observation`. Read them back in a short list.
**User:** Say what went wrong or should change next week.

### 5. Make the system quiet
**Mixer:** console
**Agent:** Ask the operator to bring the main, the preacher's channel and the monitor masters down by hand, and to turn the in-ear packs down. Check with `osc_get_meters` that nothing still sends signal to the speakers.
**User:** Bring the main and the monitors down on the console.

### 6. Amps and speakers off
**Agent:** Ask the user to confirm the amps and powered speakers are off before anything else goes off.
**User:** Switch off the amps and powered speakers first.

### 7. The rest off, in reverse
**Agent:** Read the order one line at a time and wait for each confirmation. Then call `playbook_progress` with status "done".
**User:** Switch off any processing, then the console and stage boxes, then the sources and wireless receivers. Put the wireless mics and packs on charge, and put the mics and cables away.
