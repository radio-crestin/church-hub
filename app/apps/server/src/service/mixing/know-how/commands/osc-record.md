---
description: Record the console's analyser and levels over time, then read spectrograms and a text heat map (clipping, feedback rings, mud, harshness). Audio recording comes later.
argument-hint: "[start|stop] [seconds] [strip]"
---

# Record and analyse

Follow Church Hub's mixing instructions: session, method, safety, values.

Arguments: $ARGUMENTS

What Church Hub records today: the console's analyser (RTA) on one strip and every strip's level, over time. Not yet: audio (WAV) recordings and their analysis (clipping regions, feedback Q, noise floor, phase, crest factor), and multitrack recordings (`osc-multitrack`): say so if asked, and use the analyser recording, the meters and the person's ears instead.

1. `get_active_device`: is a console connected? If not, `osc-connect`.
2. **Start**: `osc_start_rta_recording` with `source` (the strip to analyse: the main or one channel; without it, what the console measures now), `intervalMs` (100; 50 for drums and gates), and `maxDurationSeconds` if the person gave a length (30–120 s is usually enough). Tell the person to play the passage now.
3. **Stop**: `osc_stop_rta_recording`.
4. **Read it**: `osc_generate_spectrogram_png` (a greyscale picture of the analyser over time: look at it) and `osc_generate_spectrogram` (text: each strip's average, peak, lowest and clipped moments, a text heat map over time, the analyser per octave).
5. Read them with the evidence table in `mixing-analyze` and summarise the 3–5 findings that matter, each with a suggested fix. Don't change anything without asking.

Gate and compressor gain reduction are not in the recording: read `osc_get_meters` `gate` / `compressor` 2–3 times during the passage instead.
