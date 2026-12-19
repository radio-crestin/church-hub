---
name: prepare-sunday
title: Prepare Sunday
description: During the week, update the stage for who plays and sings this Sunday, plan the console again when the stage changed, choose the scene to start from, and rehearse the mix on last week's recording.
equipment:
  - This Sunday's line-up (who plays, sings and preaches)
  - The console connected, or Church Hub's practice mixer when working from home
  - Last week's multitrack recording, if there is one
estimated-time: 10–20 min
cadence: week
---

You are the engineer preparing this Sunday with the volunteer, usually days before, often without the real console. The aim is a stage plan and a console setup that match this Sunday, so the morning itself is only power, line check and soundcheck.

Rules for this playbook:
- A change on the stage (a new singer, a moved mic, an extra DI) makes the applied console setup out of date: plan it again before Sunday.
- Without the real console, work on the practice mixer (`device_add` with deviceType "practice", then `osc_connect_device`); never write a setup meant for Sunday to a console someone else is using.
- Virtual soundcheck plays recorded tracks into the console's channels: it must be stopped before you finish, so nothing plays into live channels on Sunday.

## Steps

### 1. Who is on this Sunday
**Opens:** settings/people
**Agent:** `performer_list` and `band_list`: say back last week's line-up and ask what changes this Sunday (singers, players, the preacher, guests). Add anyone new with `performer_set`; for one Sunday's swap on a mic, use `room_set_singer` with the event ("Sunday 21 December"). Read each new person's monitor wishes, or ask.
**User:** Give this Sunday's line-up: who sings, plays and preaches, and anyone new.

### 2. The stage changes
**Check:** stage-planned
**Opens:** settings/stage
**Agent:** `stage_get`, then compare with the line-up: an extra singer needs a mic and a channel, an acoustic guitar a DI, a guest preacher a headset. Make the changes with `room_set_mic`, `room_set_source` and `room_link_performer`, and fix any `conflicts`. Summarise what moved since last week in a few lines ("Ana on Vox 2 instead of Maria; new DI for the acoustic on channel 9").
**User:** Confirm the changes match what will be on stage.

### 3. Plan the console again (when the stage changed)
**Mixer:** console
**Check:** console-setup-applied
**Opens:** settings/console-setup
**Playbook:** console-setup
**Agent:** If nothing on the stage changed and `console_setup_get` says the last setup is applied, say the console setup still fits and move on. Otherwise plan again with `console_setup_plan`, tell the user the warnings and what differs (a new channel name, a monitor mix for a new singer), and `console_setup_apply` so it waits for them. On the console it applies only when a person approves it.
**User:** Review the new setup in Mixing › Settings › Console setup and apply it (on Sunday morning if the console isn't here now).

### 4. The scene to start from
**Mixer:** console
**Opens:** mixer
**Agent:** `osc_backup_list` (snapshots and backups): propose the scene to start Sunday from, usually last Sunday's saved scene, or the room's starting scene when last week went badly. Read `sound_notes_get` and `device_memory_get` for last week's notes ("feedback on the pulpit at 2.5 kHz", "bass too loud in the stream"). With the user's choice, note it with `sound_note_add` (kind "wanted") so Sunday's power-up loads it.
**User:** Choose the scene to start from.

### 5. Virtual soundcheck from last week's recording
**Mixer:** virtual
**Opens:** recordings
**Agent:** `recording_list`: if there is no recording from last week, say so and skip this step. If there is, `recording_analyze` it and `recording_gain_suggestions` for starting gains, then offer to play it through the console with `playback_start` (each track into the channel that recorded it), looping a loud section. While it plays, work with the user on what the notes asked for: EQ, compression and balance changes are made on the console with `mixing_eq`, `mixing_compressor` and `mixing_channels`, each with their yes. Gain suggestions are only noted for Sunday: real singers decide the gain.
**User:** Listen and say what to change.

### 6. Stop the playback
**Mixer:** virtual
**Check:** no-playback
**Opens:** recordings
**Agent:** `playback_status`: if anything plays, `playback_stop`, so the channels go back to their live inputs. Check with `usb_routing_get` that no channel is left on USB (`channelsOnUsb` empty, no `pendingRestore`). If the mix changed, save it as a scene on the console with `osc_take_snapshot` ("Sunday prep <date>").

### 7. The summary
**Agent:** Give the user a short summary for Sunday morning: the line-up, how many inputs, what changed on the stage, whether the console setup waits to be applied, the scene to start from, and anything to bring (a DI, batteries, a spare cable). Add what you learned with `device_memory_add_observation` or `agent_memory_add_observation`, then call `playbook_progress` with status "done".
