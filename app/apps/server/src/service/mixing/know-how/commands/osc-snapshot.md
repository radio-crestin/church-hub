---
description: Show the console's current state (all of it or one section); comparing with a saved snapshot comes later.
argument-hint: "[section, e.g. ch/01, bus, fx, dca - or 'compare with <snapshot>']"
---

# Console state

Arguments: $ARGUMENTS

Church Hub can show the console's state now. Saved snapshots (taking one, comparing with one, the raw `.scn` lines) are not in Church Hub yet: they are coming. Asked to compare, say so, and offer what works today: the change log (`osc_list_changes`) shows everything changed and by whom.

1. `get_active_device`: is a console connected? If not, `osc-connect`.
2. Read: `osc_get_state` (every strip: name, mute, fader, pan, DCAs) with an optional `section` for all of a strip's parameters (`ch/01`, a bus, an effect slot). `osc_get_scene` gives the same.
3. Summarise per strip (name, gain, high-pass, gate/dynamics/EQ on, fader, mute, sends that are on) rather than dumping every value.
4. "What changed since …": `osc_list_changes`, grouped per strip and section, first old value → last new value.

To keep today's state, ask the person to save a scene on the console itself until Church Hub's snapshots land.
