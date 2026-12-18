---
description: Read one or more parameter values from the console.
argument-hint: "[address ...] e.g. /ch/01/mix/fader /ch/01/eq/1/f"
---

# Read parameters

Follow Church Hub's mixing instructions: session, method, safety, values.

Arguments: $ARGUMENTS

1. `get_active_device`: is a console connected? If not, `osc-connect`.
2. Turn the request into addresses (the address list in the mixing instructions: X Air buses are `/bus/1`, X32 `/bus/01`). Unsure an address exists? `osc_list_parameters` with the section. A whole strip's block: `osc_get_state` with it.
3. `osc_get_parameter` with one address or an array (one call for many).
4. Show each value with its unit and, where useful, what it means ("−90 = fader closed", "mix/on OFF = muted").

To catch a value the person is about to change on the desk, `osc_watch_scene` waits for the next change and returns what moved.
