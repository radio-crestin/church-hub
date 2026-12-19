---
description: Read live meter levels from the console - inputs, gate and compressor gain reduction, buses, main.
argument-hint: "[all|input|gate|compressor|bus|main|main_out|matrix]"
---

# Live meters

Follow Church Hub's mixing instructions: session, method, safety, values.

Arguments: $ARGUMENTS

1. `get_active_device`: is a console connected? If not, `osc-connect`.
2. `osc_get_meters` with `category` (default `all`). The console streams meters only while someone reads them, so the first read can take a moment; if `ageMs` is large or there is no data yet, read again.
   - `input`: channel input level, before the fader. `gate`, `compressor`: gain reduction. `bus`, `main` (main L/R), `main_out`, `matrix` (X32).
   - `osc_get_levels` gives one compact level per strip. `osc_get_rta` is the console's analyser now (100 bands, 20 Hz–18.7 kHz).
3. Show only what matters: channels with signal, sorted by level, with name; flag anything above −6 dBFS (hot) or clipping, gate and compressor gain reduction in dB, and the main. Meters are a moment: read 2–3 times while the source plays before judging.
