# Host FX: third-party code and models

Every built-in effect, where it comes from and under what licence. Open it before adding an effect, vendoring code or
changing a dependency: third-party code must be MIT, BSD or Apache-2.0 (nothing GPL).

## Church Hub's own code
plate, hall, room, tempo-delay, slapback, bus-comp, vocal-opto, de-esser, limiter, saturator, chorus, ai-analyzer
(its measures follow librosa's), and the wrappers and control loops of every effect below. Written from the published
literature each effect's `source` names.

## Compiled in
| Effects | Code | Licence | Where |
|---|---|---|---|
| aw-buttercomp2, aw-pressure5, aw-debess, aw-point, aw-channel9, aw-totape8, aw-tube2, aw-air4, aw-baxandall2, aw-kplated, aw-galactic3, aw-verbity2, aw-doublelay | Airwindows, Chris Johnson; adapted by Paul Walker's airwin2rack (only its MIT `src/`, never its GPL JUCE build) | MIT | `vendor/airwindows` (`LICENSE-airwindows.txt`, `LICENSE-airwin2rack.md`) |
| ss-eq, ss-dynamics, ss-limiter, ss-reverb | Signalsmith Audio's DSP library and Basics, Geraint Luff | MIT | `vendor/signalsmith` (`LICENSE-dsp.txt`, `LICENSE-basics.txt`) |
| speech-agc | WebRTC's AGC2 (Google), through the `sonora` crate | BSD-3-Clause | crates.io |
| speech-denoise | DeepFilterNet 3 (Schröter et al.), model compiled in, run by `tract` | MIT or Apache-2.0 | copied in `deep-filter/` from rev `d375b2d` |
| loudness-leveler | `ebur128` (EBU R128) | MIT | crates.io |
| ai-analyzer, voice-isolator | `realfft` | MIT or Apache-2.0 | crates.io |
| voice-isolator | its streaming step as ONNX (`models/voice-isolator-{cpu,gpu}.onnx`, graphs only, no weights; exported by `models/export.py`, see `models/README.md`) | Apache-2.0 (Inworld's model) | `models/` |

## Installed on request, never bundled
| Effect | What | Licence | How |
|---|---|---|---|
| voice-isolator | Inworld Voice Isolator weights, `denoiser_realtime.safetensors` (233 MB) | Apache-2.0 | the server downloads it on an admin's request (`model::WEIGHTS_URL`), the engine checks its SHA-256 (`modelPath`) |
| voice-isolator | ONNX Runtime 1.24 (with DirectML on Windows) | MIT | the server downloads it on an admin's request (`ortLibPath`), loaded through `ort` (MIT or Apache-2.0) |

## Installed plug-ins
VST3 and CLAP plug-ins are the user's own, found on their computer, run by `church-hub-plugin-host`; nothing of them
ships with the app.
