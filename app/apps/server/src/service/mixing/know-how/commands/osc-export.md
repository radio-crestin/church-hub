---
description: Back up the console under a name, or save it as a .scn file - coming to Church Hub; what to do until then.
argument-hint: "[backup name or .scn file path]"
---

# Back up or export

Arguments: $ARGUMENTS

Church Hub can't back up or export the console yet: named backups and `.scn` files for X32-Edit / X Air Edit are coming (snapshots and backups). Say so plainly, then do what works today:

1. `get_active_device`: is a console connected?
2. Show what would be kept: `osc_get_state` (all strips), summarised per strip. Every change from now on is in the change log (`osc_list_changes`) and can be undone one by one (`osc-undo`).
3. To keep the whole console now, guide the person to save it themselves:
   - on the console: a scene in the console's Scenes page (X32: Scenes › Save; X Air: in X Air Edit, Snapshots);
   - or in X32-Edit / X Air Edit: File › Save, a `.scn` file named for when and why, e.g. `<church>-<YYYY-MM-DD-HHmm>-before-fx.scn`.
4. Write a dated note in the console's memory (`device_memory_add_observation`) saying which scene or file holds the known-good state, so a later session finds it.

A good backup name says when and why: "Soundcheck done", "Before FX changes", "Easter service".
