---
name: power-up
title: Power up and check lines
description: On Sunday morning, power the system up in a safe order, connect the console, make sure nothing plays into the live channels, check the stage matches the plan, and line-check every input group before the soundcheck.
equipment:
  - The console, the stage boxes and every source cabled as planned
  - Charged batteries for every wireless mic and in-ear pack
  - Someone on stage to talk, play or carry a phone into each mic
estimated-time: 15–30 min
cadence: day
---

You are the engineer arriving with the volunteer on Sunday morning. The goal is proof that every source reaches its channel cleanly before anyone builds a mix. A line check is valid for this day only: last week's does not count.

Rules for this playbook:
- Power on in this order: sources and wireless receivers, stage boxes and the console, processing, then amps and powered speakers last, with their levels down. Thumps from gear switched on after the amps can damage speakers.
- Never switch phantom power without warning the user first, and never on a ribbon mic.
- A phone test signal proves the line works; it never sets a singer's or the preacher's gain. That is the soundcheck.
- The preacher's channel and the main are protected: ask the user to mute or lower them by hand when needed.

## Steps

### 1. Power on, amps last
**Agent:** Read the order to the user one line at a time and ask them to confirm each line before the next. Ask how many hours the wireless batteries show and note any below the length of the service plus an hour.
**User:** Check cables and stands on the stage. Switch on the sources and wireless receivers, then the stage boxes and the console, then any processing; then the amps and powered speakers, with their levels down; then bring the levels up slowly. Fit fresh or charged batteries in every wireless mic and in-ear pack.

### 2. Connect the console
**Mixer:** console
**Check:** console-connected
**Opens:** settings/devices
**Agent:** `osc_list_devices`; if the console isn't connected, `osc_connect_device`. `osc_get_state` and `osc_get_meters` to check the meters move. If this week's console setup still waits (`console_setup_get` status `awaiting-approval`), ask the user to apply it now in Settings › Mixing › Console setup. If the scene to start from was chosen in Prepare Sunday (`sound_notes_get`), offer to load it on the console with `osc_restore_snapshot` (`dryRun` first to show what changes).
**User:** Apply the console setup and approve the scene, if asked.

### 3. Nothing playing into the live channels
**Mixer:** virtual
**Check:** no-playback
**Opens:** recordings
**Agent:** `playback_status`: if a virtual soundcheck is still playing or paused, `playback_stop`. Then `usb_routing_get`: every channel back on its live input (`channelsOnUsb` empty) and nothing left to put back (`pendingRestore`). Say so in one line when it is already clear.

### 4. The stage matches the plan
**Check:** stage-planned
**Opens:** settings/stage
**Agent:** `stage_get` and `room_list_inputs`: read the plan back by group (pulpit and lapel, vocals, drums and bass, keys, playback and phones) and ask the user to confirm what is really on stage. Anything different (a mic moved to another channel, a singer missing) goes on the stage with `room_set_mic` or `room_set_source`; then say the console setup is out of date and offer to plan it again (`console-setup` playbook).
**User:** Walk the stage and confirm each group, or say what is different.

### 5. Line check: pulpit and lapel
**Mixer:** console
**Playbook:** line-check
**Agent:** Check the preacher's headset or lapel and the pulpit mic first, then the backup mic, as in the `line-check` playbook: ask for normal and loud speech, read `osc_get_meters` (category `input`) several times, and judge the peak (-18 to -12 dBFS is healthy). With the preacher not here yet, check the line with a phone signal and leave the gain for the soundcheck. If the preacher's channel isn't set in Settings › Mixing › AI agents, ask the user to set it now.
**User:** Talk into each speaking mic when asked.

### 6. Line check: vocals
**Mixer:** console
**Playbook:** phone-line-check
**Agent:** Check every vocal mic, one at a time, by its singer's name. With the singers not here yet, run the `phone-line-check` playbook (`signal_phone_start`, then `signal_phone_check` per mic and `signal_phone_summary`) so the user walks the mics with a phone. A silent mic: check the channel, the cable, the mute on the mic, and phantom for a condenser (warn first).
**User:** Sing or play the phone signal into each vocal mic.

### 7. Line check: drums and bass
**Mixer:** console
**Playbook:** line-check
**Agent:** Kick, snare, toms, overheads, then the bass DI or amp mic, as in the `line-check` playbook. Drums peak a little higher (-18 to -10 dBFS); a DI with no signal: check its battery or phantom and the instrument's volume first.
**User:** Ask the drummer and bass player to play each part when asked.

### 8. Line check: keys, playback and phones
**Mixer:** console
**Playbook:** line-check
**Agent:** Keys, guitars on DI, the playback computer and any phone or tablet input: check both sides of every stereo source (left on the odd channel, right on the even), and that the source plays at its normal volume before you judge the gain.
**User:** Play each source when asked.

### 9. Fix what is off
**Mixer:** console
**Agent:** Show one table: channel, source, peak, verdict (ok, low, hot, clipping, no signal) and the fix. Apply the agreed gain and phantom changes on the console with `mixing_input` (warn before phantom), then ask for sound again on each changed input. Name what is left for the user (a cable to swap, a battery, a mic on the wrong channel). Add each finding with `device_memory_add_observation` (topic `channel` or `preamp`), then call `playbook_progress` with status "done".
**User:** Approve the fixes and swap anything faulty.
