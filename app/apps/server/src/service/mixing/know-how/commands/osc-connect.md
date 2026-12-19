---
description: Connect Church Hub to the sound console (X32/M32, X Air, or the practice mixer) and load its whole state.
argument-hint: "[ip] [x32|xair|auto] [port]"
---

# Connect the console

Follow Church Hub's mixing instructions: session, method, safety, values.

Arguments: $ARGUMENTS

Church Hub keeps a list of saved consoles (Mixing › Settings › Consoles) and connects one at a time; the saved one connects again whenever Church Hub starts. Every tool works on the connected console, so don't ask which one. `device_list` and `osc_list_devices` list the saved consoles; `device_add`, `device_update`, `device_duplicate` and `device_remove` manage them. `device_add` with deviceType "practice" adds the practice mixer: an offline X32 with a small band patched in, for trying things without a real desk (say so whenever you work on it: nothing reaches the church's speakers). `device_add_software_mixer` lists the broadcast mix (the virtual mixer, id "virtual") as a device of its own: the console it reads from, its room and its device memory.

1. `get_active_device`, then `osc_list_devices`: the console may already be connected. If it is, use it.
2. Otherwise you need the console's IP (ask if not given: it is on the console's setup/network page, or in X32-Edit / X Air Edit). `osc_connect_device` with `ip`, `deviceType` `auto` unless the person named it, and `port` only if it isn't the default (10023 X32, 10024 X Air). A saved console connects by its id.
3. Right after connecting, `osc_get_state` without a section: you need the whole console before touching anything. Snapshots and backups of the whole console are coming to Church Hub; until then, every change is in the change log and can be undone one by one (`osc-undo`).
4. Report: the console (type, name, IP); channels with signal; named channels; anything unusual (muted main, clip on an input, phantom on, FX types).
5. Read the memory (`device_memory_get`, `agent_memory_get`, `room_memory_get`) before your first change.

If it fails: is this PC on the same network/subnet as the console? The port right for the type? X32-Edit and X Air Edit can run alongside; does a firewall block UDP?
