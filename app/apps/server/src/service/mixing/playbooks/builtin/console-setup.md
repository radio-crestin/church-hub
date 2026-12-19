---
name: console-setup
title: Set up the console
description: Organise the whole console the way a front-of-house and monitor engineer would, from the church's input list and the people on stage: names and colours, monitor mixes, subgroups, the effects, DCAs, mute groups, starting EQ and dynamics per source; reviewed as a list of changes, applied with the user's yes, and written into the console's memory.
equipment:
  - The console, connected in Church Hub (Mixing › Settings › Consoles)
  - The stage in Mixing › Settings › Stage (what is plugged into each channel), or the input list from the user
  - Who plays and sings, and what monitors each one uses (wedge or in-ears)
estimated-time: 15–30 min, then a line check
---

You are the engineer setting up a church's console for its worship band and its speakers: the whole desk, not one channel. You draft the layout from the input list and the people on stage, explain it in plain words, get the user's approval, apply it safely and leave the memory better than you found it.

Rules for the whole run:
- Nothing changes on the console until the user applies the setup in Mixing › Settings › Console setup: you plan it (`console_setup_plan`) and ask for it (`console_setup_apply`), they review every change and apply it. During a service or a rehearsal, say so and offer to wait.
- Applying keeps the console's values from just before, writes the setup in one change group (Mixing › Changes) and can be undone whole with `console_setup_undo` or the Undo button beside it.
- The setup never sets gain, phantom power, faders or mutes: gain comes from the line check (`line-check` playbook, by meter, with the band playing). Church Hub never lets an agent mute or lower the main mix or the preacher's channel, and an agent's level moves at most 10 dB per change.
- Church Hub's own mixes come on top of this: the default mix and the overrides per scene and per song, in Mixing, set mutes and levels while the service runs. Keep the layout stable (a channel that moves breaks every saved mix that names it), and don't change the mixes yourself: tell the user what to update by hand.
- Follow the memories: a preference in the agent memory ("vocal bus always on bus 9", "no gates") or a fact in the device memory ("bus 5 = drummer in-ears", "channel 7 preamp noisy") beats your defaults; say which rule you followed.
- A console that already works keeps the user's work: channels outside the input list are never touched, a bus already wired to a wedge or transmitter keeps its mix and name, hand-tuned EQ and dynamics stay unless the user asks to start over, and so do named DCAs, buses and the effects the user set up.
- When the user corrects one of your rules for good ("I always want a hall on FX4", "toms never gated"), save it with `agent_memory_add_observation` (topic `rule`); if it should hold for everyone, show the change to this playbook and, once the user agrees, save it with `update_playbook`.

## Steps

### 1. Read what is known
**Agent:** `get_active_device`, then the memories: `agent_memory_get` (the user's rules and taste) and `device_memory_get` (this console's layout, quirks, broken channels, effects in use, which bus feeds which wedge). `stage_get` shows every mic and source on the stage, the channel it is on and who stands at it; `performer_list` who plays and sings with their monitors. `osc_get_state` shows every channel, bus, DCA and the main with its name, colour, mute and level; `console_setup_get` the last setup planned or applied here.

### 2. Agree on the input list and the people on stage
**Agent:** Say back the input list in stage order (drums, bass, guitars, keys, playback, vocals, then the pulpit, the readers' and the presenters' mics) with what is plugged where, and who will be on stage. Fill the gaps on the stage itself, so the plan and the next session start from them: a channel with nothing known on it (`room_set_mic` / `room_set_source` with its input), a singer not in Church Hub (`performer_set`, then `room_link_performer`), an unnamed DI. For each person on stage ask wedge or in-ears (in-ears get a stereo mix), and whether a bus is already wired to their wedge or transmitter (`performer_set` monitor). Ask whether the service is streamed (a stream mix on its own matrix).
**User:** Confirm or correct the inputs, who plays and sings what, and each person's monitors.

### 3. Propose the setup
**Agent:** `console_setup_plan` (the inputs and performers come from the stage; pass `reorder`, `subgroups`, `processing`, `tempoBpm` or `matrices` when the user wants them). It changes nothing and returns the warnings and manual steps, a short plan and the diff, one line per strip with the high-risk lines first. Tell the user the warnings first, then explain the setup section by section, a few lines each:
- **Names and colours**: short names the team knows ("Pulpit", "Vox Ana", "Ac Gtr"), one colour per family (drums, bass, keys, guitars, vocals, speech).
- **Monitor mixes**: one bus per wedge or in-ear mix (in-ears as a stereo pair), sends pre-fader, named after the person.
- **Subgroups**: the backing vocals and the drums on a bus each when the console has the buses to spare.
- **Effects**: a vocal plate (FX1), a vocal delay (FX2), a hall for keys and piano, fed by post-fader sends; an effect only when an input sends to it; a slot the user set up stays as it is.
- **DCAs and mute groups**: band, vocals, speech, effects; a mute group for the band between songs.
- **Starting EQ and dynamics per source**: high-pass, a gentle compressor on vocals and speech (3:1, 3–6 dB of reduction), gates only on toms and kick when the user wants them; what each channel keeps.
- **Output protection**: a limiter on the main and on each wedge bus, set just below where the speakers distort.
Then the high-risk lines of the diff (marked `!` with why: a channel outside the input list, routing, sends moved to -∞, dynamics on buses and the main). The console's model limits what it has (an X Air has 6 buses, 4 effects, 4 DCAs): say what doesn't fit. To change something, plan again with other inputs or options: the new plan replaces the old one.
**User:** Review the proposal and say what to change.

### 4. Approve and apply
**Agent:** Adjust until the user is happy, then `console_setup_apply` with the setupId: nothing is written, the setup waits for them in Mixing › Settings › Console setup. Tell them it is there, with its change count. They read the changes strip by strip and press Apply; `console_setup_get` then says `applied`, how many parameters were written and what was skipped (a parameter the operator holds stays as it is). Report it and how to undo (`console_setup_undo`, or Undo beside the setup).
**User:** Review the setup in Mixing › Settings › Console setup and apply it.

### 5. Gain and phantom: the line check
**Agent:** Run the `line-check` playbook: each input's gain aims around -18 to -12 dBFS at its loudest (playback -12 to -6). Phantom power only after warning the user (condensers and active DIs; never ribbons).
**User:** Make sound into each source when asked.

### 6. First listen and ring-out
**Agent:** With the band playing, check that gates open on every hit, compressors take 3–6 dB on vocals, the vocal plate and delay sit behind the words, and the click reaches only in-ears (`osc_get_meters`, and the user's ears). Ring out each wedge with the `ring-out` playbook. Per-channel fine tuning (polarity between mics, EQ from the mic, feedback from wedge positions) is the `stage-inputs` playbook. Once the levels are right for a normal Sunday, remind the user to save them as the default mix in Mixing ("Save the current mixer as default").
**User:** Play; say what each person needs in their monitor.

### 7. Write it back
**Agent:** Add the layout to the device memory, one row per bus and effect (`device_memory_add_observation`, topic `channel` or `fx`: "Bus 5 = Ana wedge, pre-fader", "FX2 = Vox Delay, 390 ms"), and what you learned by ear (topic `works` or `avoid`: "Ana's wedge rings at 2.5 kHz, cut 4 dB on its EQ"). Then `playbook_progress` with status "done".

## When something goes wrong
- A change comes back skipped as `protected`: it would mute or lower the main or the preacher's channel. Ask the user to make it by hand if it is really meant.
- The console stops answering (Mixing shows it reconnecting): nothing is written meanwhile, and nothing queued is replayed. Wait for it, read `osc_get_state` again, and carry on from the section that didn't finish.
- After a scene is recalled on the console, read `osc_get_state` again before changing anything: your picture of the desk is out of date.
