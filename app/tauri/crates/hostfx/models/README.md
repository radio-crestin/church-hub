# Host FX models

What the engine compiles in or checks for the `voice-isolator` effect (`src/fx/voice_isolator/`), and where each
comes from.

| File | What it is | Pinned in |
|---|---|---|
| `voice-isolator-cpu.onnx` | One 10 ms streaming hop of Inworld's network, bands scanned one by one (for a CPU) | `model::GRAPH_CPU_SHA256` |
| `voice-isolator-gpu.onnx` | The same hop, bands scanned in six log-steps (for DirectML or CoreML) | `model::GRAPH_GPU_SHA256` |
| `onnxruntime.json` | SHA-256 of ONNX Runtime's files per platform, as the server extracts them | read by the server and the engine |
| `export.py` | The script that writes the two graphs | |

## The graphs

- **Source model**: Inworld Voice Isolator, `voice-isolator-v1-realtime` (Inworld AI,
  <https://github.com/inworld-ai/voice-isolator>), code and weights Apache-2.0. The network's code comes from the
  `inworld-voice-isolation` package, version 1.0.0 on PyPI (pinned in `export.py`'s header).
- **Weights**: none in the graphs. Each of their 665 initializers is an ONNX external tensor pointing by byte offset
  into Inworld's own `denoiser_realtime.safetensors`, from Hugging Face `inworld/voice-isolator` at revision
  `9b0285b3fe8403aa8e2f1dbb2165a80a4294c970` (SHA-256 `76598f05…7ae0f`, `model::WEIGHTS_SHA256`). The server
  downloads that file, and the engine writes the graph beside it so that ONNX Runtime reads both as one model.
  Inworld's NOTICE says the weights were trained on Inworld's own data and on VocalSet (CC BY 4.0),
  IndicVoices-R (CC BY 4.0) and VCTK (ODC-By 1.0).
- **Settings**: a 48-frame attention cache (`model::CACHE`, 0.48 s), the model's default 2-frame look-ahead, opset
  17. Exported with PyTorch 2.15.0 (the graphs' `producer_version`).
- **Origin**: both files were made in AI Mixing (commit `96a9fed`, "Voice isolator: Inworld's model on the GPU",
  2026-11-19) by `scripts/voice-isolator/export_onnx.py` and copied here byte for byte. `export.py` is that script,
  with this repository's paths in its comments, the engine's cache as the default `--cache`, and ONNX Runtime added
  to its dependencies (its `--check` needs it). The doc string it writes into a graph still names the script's
  original path, so a re-export matches the committed files.

## Exporting them again

You need [uv](https://docs.astral.sh/uv/) and the weights file. The command takes a few minutes on a CPU.

```sh
uv run app/tauri/crates/hostfx/models/export.py --weights denoiser_realtime.safetensors \
    --cache 48 --scan sequential --out app/tauri/crates/hostfx/models/voice-isolator-cpu.onnx --check 5
uv run app/tauri/crates/hostfx/models/export.py --weights denoiser_realtime.safetensors \
    --cache 48 --scan parallel --out app/tauri/crates/hostfx/models/voice-isolator-gpu.onnx --check 5
```

`--check 5` runs 5 s of a test signal through the new graph (ONNX Runtime, CPU) and through the package's own
`Stream`, and prints how far apart they are. AI Mixing measured 62 dB (float rounding).

What a re-export gives:

- **GPU graph**: its doc string and metadata are those of the committed file. It is the same file byte for byte
  only with the PyTorch that made it (2.15.0): another PyTorch version can number the nodes differently.
- **CPU graph**: it was exported before the script had `--scan`, when the sequential scan was the only one. A
  re-export with `--scan sequential` computes the same thing, but its doc string adds ", sequential band scan" and its
  metadata a `scan` entry, so its bytes and SHA-256 differ from the committed file.

After a re-export, put the new SHA-256s in `GRAPH_CPU_SHA256` and `GRAPH_GPU_SHA256`
(`src/fx/voice_isolator/model.rs`). `cargo test -p church-hub-hostfx --lib voice_isolator::model` fails until they
match. Then run the effect's tests against the model, as `src/fx/tests.rs` (`mod voice_isolator`) describes. The
engine names the graph it writes beside the weights by its content, so an updated graph never reads an old one.

## ONNX Runtime

`onnxruntime.json` holds the SHA-256 of each file the server extracts from Microsoft's pinned NuGet packages
(`app/apps/server/src/service/mixing/hostfx/voiceIsolator/voiceIsolatorPackages.ts`), by Node's
`<platform>-<arch>`. The server checks the files after extracting them. The engine checks the library it loads
(and `DirectML.dll` beside it on Windows) before loading it.
