# macOS signing of the app's own executables

How the sidecar and the bundled FFmpeg are signed on macOS, each with its own entitlements, and what must change once the app gets a Developer ID. Open it before touching `signMacBinary.ts`, `app/tauri/entitlements/` or the macOS bundle settings.

Today the app is signed ad hoc (no Developer ID). `app/apps/server/scripts/signMacBinary.ts` signs each executable of the app's own ad hoc with its own entitlements, least privilege (`app/tauri/entitlements/`): FFmpeg the camera and microphone, the sidecar Bun's JIT. No hardened runtime (`--options runtime`): nothing asks for it without notarization. Ad hoc signing needs no identity, so the CI step cannot fail for want of one.

**With Developer ID signing (and notarization) later:** Tauri re-signs every `externalBin` with the app's identity and the app's entitlements (`--force`), and cannot give one its own ([tauri#16211](https://github.com/tauri-apps/tauri/issues/16211), closed as not planned). So the sidecar and FFmpeg must then ship pre-signed, each with its own entitlements and the hardened runtime, through `bundle.macOS.files` (copied into the bundle as they are), not as `externalBin`; Bun's JIT then needs the entitlements Bun's codesign docs list, checked on Apple Silicon and Intel.
