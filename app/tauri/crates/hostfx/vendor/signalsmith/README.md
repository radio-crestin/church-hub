# Signalsmith effects, vendored

Signalsmith Audio's (Geraint Luff) [DSP library](https://github.com/Signalsmith-Audio/dsp) and [Basics](https://github.com/Signalsmith-Audio/basics) effects, compiled into the audio engine (`build.rs`) and wrapped as host effects by `src/fx/signalsmith.rs`.
Open it to update them, add one, or check where they come from.

- **Source:** `include/signalsmith-dsp/` from Signalsmith-Audio/dsp at `ca390d28c41ea5108a528e2e81faa4088f2f8ac8` (2026-10-13), and `include/signalsmith-basics/{dynamics,limiter,reverb}.h` plus `include/stfx/stfx-library.h` from Signalsmith-Audio/basics at `369e906e03760ec219d07b06fa06dc4fd099f377` (2026-09-30), copied unchanged (only the headers they include).
- **License:** MIT, both (`LICENSE-dsp.txt`, `LICENSE-basics.txt`). The notices ship in `THIRD_PARTY_NOTICES.md`.
- **Ours:** `shim.cpp`, the C interface Rust calls. It reads each effect's parameters from the effect's own `state()` description, runs the Basics limiter at 4x between the DSP library's oversamplers for true-peak limiting, and arranges the DSP library's biquads (Vicanek's matched design) as a parametric EQ.

To add a Basics effect: copy its header (and any DSP header it includes), add a line to `make()` in `shim.cpp`, and an entry in `src/fx/signalsmith.rs`.
