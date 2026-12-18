# Airwindows effects, vendored

Thirteen of Chris Johnson's [Airwindows](https://github.com/airwindows/airwindows) effects, compiled into the audio engine (`build.rs`) and wrapped as host effects by `src/fx/airwindows.rs`.
Open it to update them, add one, or check where they come from.

- **Source:** [baconpaul/airwin2rack](https://github.com/baconpaul/airwin2rack) at `8a67b80e04230a5cf40e84d6e8b9a2fd70b13a75` (2026-10-11): `src/airwin_consolidated_base.*` and `src/autogen_airwin/<Name>{.h,.cpp,Proc.cpp}`, copied unchanged. That repo adapts each Airwindows plugin to one small base class with no VST SDK.
- **License:** MIT, both: Airwindows © 2018 Chris Johnson (`LICENSE-airwindows.txt`), the adaptation © 2019-2026 Paul Walker (`LICENSE-airwin2rack.md`). Only `src/`, `libs/airwindows` and the `airwin-registry` target of airwin2rack are MIT; its JUCE plugin build is GPL-3 and is **not** used. The notices ship in `THIRD_PARTY_NOTICES.md`.
- **Ours:** `shim.cpp`, the C interface Rust calls.

To add an effect: copy its three files into `effects/`, add its name to `AIRWINDOWS_EFFECTS` in `shim.cpp`, and describe it in `src/fx/airwindows.rs` (parameters with help, notes, tags, presets). Its documentation is in the [Airwindopedia](https://github.com/airwindows/airwindows/blob/master/Airwindopedia.txt).
