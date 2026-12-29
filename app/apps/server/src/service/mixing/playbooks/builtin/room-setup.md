---
name: room-setup
title: Set up the room
description: Once per room and console, connect the console, describe the room and its stage, apply a console setup planned from it, protect the preacher's channel, and set up phones, remotes and the stream, so every Sunday starts from a known, tested system.
equipment:
  - The console, on and on the same network as this computer
  - The console's USB cable to this computer (for recording and virtual soundcheck)
  - The church's input list: every mic, DI and playback source, and who stands where
  - The speakers and wedges cabled to their outputs
estimated-time: 1–3 hours
cadence: once
---

You are the engineer commissioning this room with a volunteer who will run it every Sunday. What you set up here is the baseline every week starts from, so take it slowly and confirm each part with the user before going on. Steps already green in Church Hub get a one-line confirmation, then you move on.

Rules for this playbook:
- Nothing loud before the stage is quiet: keep the amps and powered speakers off, or the outputs down, while phantom power or patching changes.
- Never switch phantom power without warning the user first, and never on a ribbon mic.
- The preacher's channel and the main mix are protected: Church Hub never lets an agent mute or lower them. Once the preacher's channel is set, it stays protected in every playbook.
- The starting scene saved at the end belongs to the room: later Sunday scenes are saved under their own names and never replace it.

## Steps

### 1. Connect the console
**Mixer:** console
**Check:** console-connected
**Opens:** settings/devices
**Agent:** `osc_list_devices`. With no console connected, ask for its IP address and connect with `osc_connect_device` (or `device_add` first for a console Church Hub doesn't know). Read it whole with `osc_get_state` and check the meters move with `osc_get_meters`. Then the console's USB interface: `osc_list_audio_devices`, and `osc_set_audio_device` with the one marked `mixer`, so recordings and virtual soundcheck use it. Read `device_memory_get` for what earlier sessions learned about this console.
**User:** Make sure the console is on, on the network, and its USB cable is in this computer.

### 2. The room
**Check:** room-ready
**Opens:** rooms
**Agent:** `room_list`. If the room isn't there, `room_create` it with its rough size and make it active; then add each speaker with `room_set_speaker`, its `output` chosen from `room_list_outputs` and confirmed with the user (mains, subs, fills, each wedge). Read `room_memory_get` for what is known about it.
**User:** Name the room and say which speakers and wedges it has and where they stand.

### 3. The stage plan
**Check:** stage-planned
**Opens:** settings/stage
**Agent:** `stage_get`. Agree on the input list in stage order (drums, bass, guitars, keys, playback, vocals, then the pulpit and lapel mics) and put each on its channel: `room_set_mic` (model from `equipment_mic_library`) or `room_set_source` for DIs and playback. Add the regular people with `performer_set` and place them with `room_link_performer`, each with wedge or in-ears. Report any `conflicts` (two things on one channel) and fix them with the user.
**User:** Confirm what is plugged into each channel and who usually stands where.

### 4. Plan and apply the console setup
**Mixer:** console
**Check:** console-setup-applied
**Opens:** settings/console-setup
**Playbook:** console-setup
**Agent:** Run the `console-setup` playbook: `console_setup_plan` from the stage, explain it to the user, then `console_setup_apply` so it waits for their approval. On the console it sets names, colours, pre-fader monitor mixes, effects, DCAs, starting HPF, EQ and dynamics; it never touches gain, phantom or faders. `console_setup_get` says when it is applied.
**User:** Review the setup in Settings › Mixing › Console setup and apply it.

### 5. Protect the preacher
**Check:** preacher-channel-set
**Opens:** settings/safety
**Agent:** From `stage_get` and `room_list_inputs`, name the channel the sermon mic is on (headset or lapel) and the backup mic's channel. Ask the user to set the preacher's channel in Settings › Mixing › AI agents (an agent can't set it). Once it is set, explain what it means: no agent and no automation step can mute or lower that channel or the main; only a person can. Note the backup channel with `device_memory_add_observation` (topic `channel`).
**User:** Set the preacher's channel in Settings › Mixing › AI agents.

### 6. The speakers and feedback margin
**Mixer:** console
**Opens:** rooms
**Playbook:** ring-out
**Agent:** Ask whether the system has been tuned before (an engineer's calibration, or `measure_get_results` has a measurement). If not, offer the `room-measurement` playbook to tune the speakers now, or leave it for an engineer. Then the feedback margin: run the `ring-out` playbook on each wedge and the PA with the real mics in place (cuts of 2–4 dB at Q 6–12, aiming to leave 3–6 dB before feedback). Record what was found.
**User:** Choose whether to measure and ring out now; for a ring-out, clear the room and wear hearing protection.

### 7. Phones and remotes
**Mixer:** console
**Opens:** settings/devices
**Agent:** If anyone will listen on a phone (a musician's in-ear mix, or the operator walking the room), plan it with `monitor_routing_plan` for that mix, show the plan, and with the user's yes apply it on the console with `monitor_routing_apply`; `monitor_routing_status` confirms it. For each musician with a remote or a personal mixer, ask the user to confirm it can change only that person's own mix, never the main or the preacher.
**User:** Say who listens on a phone and who has a remote; confirm each remote is limited to its own mix.

### 8. The stream and OBS (if the service is streamed)
**Mixer:** virtual
**Check:** obs-connected
**Opens:** stream
**Agent:** Ask whether the service is streamed or recorded for online. If not, say so and skip. If so, `obs_status`; when OBS isn't connected, `obs_connect` (with the user's host, port and password, or the saved ones). Check the mixer audio reaches OBS once, not twice (`warnings` in `obs_status`). In Church Hub's virtual mixer, ask the user to set the stream bus target to -17 LUFS integrated with a -2 dBTP limiter, and offer a camera sync test (`obs_sync_start`) if picture and sound drift.
**User:** Give OBS's connection details if asked, and set the stream target in Mixer, on the stream's mix, under More › Output.

### 9. Save the starting scene
**Mixer:** console
**Check:** scene-saved-today
**Opens:** mixer
**Agent:** Once the user is happy with the baseline, save it on the console as the room's starting point: `osc_take_snapshot` named "<room> starting scene", and `osc_backup_create` for a full backup. Tell the user Sunday scenes are saved separately so this one stays clean. Write the layout and anything learned into the memories (`device_memory_add_observation`, `room_memory_add_observation`, one row each), then call `playbook_progress` with status "done".
