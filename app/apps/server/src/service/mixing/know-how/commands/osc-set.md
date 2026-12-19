---
description: Set one or more parameter values on the console, logged in the change log for undo.
argument-hint: "[address] [value] e.g. /ch/01/mix/fader -5"
---

# Set parameters

Follow Church Hub's mixing instructions: session, method, safety, values.

Arguments: $ARGUMENTS

1. `get_active_device`: is a console connected? If not, `osc-connect`.
2. Check the address and allowed values with `osc_list_parameters` if in doubt. Values: dB, Hz, `"ON"`/`"OFF"`, enum labels as strings (`"4.0"`, not `4`).
3. Read the current value (`osc_get_parameter`) so you can state the change and undo it.
4. Safety: a fader, send, gain or makeup move over a few dB, an unmute, phantom, routing, or a main or monitor change needs the person's OK first. Church Hub itself refuses muting or lowering the main or the preacher's channel, moves over 10 dB, and more than one change set from you every 10 s, and skips a parameter the operator locked (they moved it: it stays theirs until they resume it in the app). Say what was refused or skipped and why.
5. Show it: `map_highlight` the controls and the values you are about to set; if the person applies or dismisses it in the app (`map_status`), don't set it again.
6. `osc_set_parameter` with `address` + `value`, or `params` for several in one call (one change set). `osc_set_live` is for a value you move in steps while the person listens: the steps are logged as one change.
7. Report old → new for each value; `osc_undo_change` reverts any of them. `map_clear` when done.
