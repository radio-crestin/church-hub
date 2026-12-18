---
description: Load a .scn scene file onto the console safely - coming to Church Hub; how to do it by hand and check it until then.
argument-hint: "[file path]"
---

# Import a scene file

Follow Church Hub's mixing instructions: session, method, safety, values.

Arguments: $ARGUMENTS

Church Hub can't import a scene file yet (snapshots and backups are coming). Say so plainly. The know-how still holds, for when the person loads it themselves:

Loading a scene overwrites every value it contains, including faders, mutes and sends: on a live system the speakers and monitors can jump in level.

1. Never during a service. Ask whether anyone is in the room and whether the system is live.
2. Before: `osc_get_state` and summarise the state now (levels, mutes, routing of the main and monitor buses), so you can say afterwards what changed.
3. The person loads it in X32-Edit / X Air Edit (File › Open, then send to the console) or from the console's Scenes page. Both let them load only some sections (e.g. channel EQ, not the faders): offer that when only part of the scene is wanted.
4. After: `osc_get_state` again and `osc_get_meters` `main`; summarise per strip what changed, flagging level, mute and routing changes. The load shows in the change log (`osc_list_changes`) as the console's changes; Church Hub's locks treat them as the operator's.
5. Write which scene was loaded and why in `device_memory_add_observation`.
