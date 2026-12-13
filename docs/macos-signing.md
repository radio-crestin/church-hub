# macOS signing of the app's own executables

How the sidecar and the bundled FFmpeg are signed on macOS, each with its own entitlements, and what must change once the app gets a Developer ID. Open it before touching `signMacBinary.ts`, `app/tauri/entitlements/` or the macOS bundle settings.

Today the app is signed ad hoc (no Developer ID). `app/apps/server/scripts/signMacBinary.ts` signs each executable of the app's own ad hoc with its own entitlements (`app/tauri/entitlements/`), without the hardened runtime (`--options runtime`): nothing asks for it without notarization, and so **none of the entitlements is enforced yet**. Ad hoc signing needs no identity, so the CI step cannot fail for want of one.

The entitlements, for the day the hardened runtime is on:

| Executable | Entitlements | Why |
| --- | --- | --- |
| FFmpeg | `device.camera`, `device.audio-input` | The Camera stream source. No JIT, no foreign dylibs. |
| Sidecar | `cs.allow-jit`, `cs.allow-unsigned-executable-memory`, `cs.disable-executable-page-protection`, `cs.disable-library-validation` | Bun's recommended set without `allow-dyld-environment-variables`: JavaScriptCore's JIT, bun:ffi's stubs compiled at run time (the CoreMIDI client), and the MIDI prebuild `midi.node`, signed by another team or ad hoc. No camera or microphone: those stay with FFmpeg. |

Checked once locally (2026-12-13, Apple Silicon), the compiled sidecar signed ad hoc with `--options runtime` in a `.app` layout with `midi.node`: with `cs.allow-jit` alone, `midi.node` is refused ("mapping process and mapped file (non-platform) have different Team IDs") and MIDI is off; with the set above it loads, the CoreMIDI client starts, and `bun run smoke:sidecar` passes (its own layout has no `midi.node`, so it does not show this). **Re-test the list when notarization lands**, with the Developer ID signature itself. The x64 sidecar is never smoke-run in CI (`test.yml` runs `macos-latest`, Apple Silicon; the Intel build is cross-compiled): a run under Rosetta would close that gap.

**With Developer ID signing (and notarization) later:** Tauri re-signs every `externalBin` with the app's identity and the app's entitlements (`--force`), and cannot give one its own ([tauri#16211](https://github.com/tauri-apps/tauri/issues/16211), closed as not planned). So the sidecar and FFmpeg must then ship pre-signed, each with its own entitlements and the hardened runtime, through `bundle.macOS.files` (copied into the bundle as they are), not as `externalBin`.
