# macOS signing

How the macOS app is signed: each of its own executables with its own entitlements, ad hoc in every build, and with Bringes' Developer ID, notarized, for the files churches download. Open it before touching `signMacBinary.ts`, `app/tauri/entitlements/`, the macOS bundle settings or `app/scripts/release/`.

The macOS app churches download (the DMGs and the updater archives, which the hub copies from the GitHub release: [release-downloads.md](release-downloads.md)) is signed with Bringes' Developer ID and notarized by Apple, so it opens without the "damaged" warning or `xattr -c`. The signing happens on the release Mac only: its keys never go into the repository or CI. CI still builds every platform for each tag. Its macOS build stays unsigned, and the release Mac then replaces CI's macOS files on the release with the signed ones. Windows is not signed yet (no certificate).

## When, in a release

1. `scripts/release.sh <version>`, merge, then `scripts/release.sh tag`, as usual ([auto-update.md](auto-update.md#pre-release-first-then-latest)).
2. On the release Mac, check out the tag and build. This can run while CI runs; it took 18 minutes for both Macs, notarization included (longer when Rust builds from scratch):
   ```bash
   git fetch origin --tags && git switch --detach v<version>
   cd app && bun run release:macos:build
   ```
3. Once CI has published the pre-release (it has `latest.json` then), check what will change, then replace the macOS files:
   ```bash
   bun run release:macos:publish -- v<version> --dry-run
   bun run release:macos:publish -- v<version>
   ```
4. Try the installers from the release page: install the signed DMG and start a camera livestream once from it (macOS asks for the camera and microphone, and the stream shows the camera). Then, once GitHub's full tests are green on the version (`promote` refuses it before), `scripts/release.sh promote`, which also updates the [Homebrew cask](#homebrew).

If CI's macOS jobs are re-run after step 3, they upload unsigned files again: run step 3 again.

## What the build does

`app/scripts/release/buildMacosSigned.ts` builds the Intel Mac, then Apple Silicon, the same way CI does (`build-desktop.yml`). It runs in CI's environment: `CI=true`, and the backend from the `BACKEND_PUBLIC_URL` repo variable, read with `gh` at build time (a `gh` token without admin rights on the repo gets HTTP 403; set `CHURCH_HUB_BUILD_BACKEND_URL` to the same address instead). For each Mac it:

1. compiles the sidecar for that target (`apps/server/scripts/compile.ts <triple>`), with that target's MIDI module and FFmpeg;
2. signs every Mach-O file among the bundle's resources (today `midi-native/midi.node`) with the Developer ID. Tauri signs the app and its `externalBin` (sidecar, FFmpeg) but not resources, and Apple refuses unsigned code anywhere in the bundle;
3. runs `tauri build --target <triple> --bundles app,dmg` with `app/scripts/release/codesign-shim` first on `PATH`. Tauri signs the app and its `externalBin` with the hardened runtime and the Developer ID, but would give every one of them the same entitlements (it cannot give one its own, [tauri#16211](https://github.com/tauri-apps/tauri/issues/16211)); the shim adds `app/tauri/entitlements/<name>.plist` when it signs `Contents/MacOS/church-hub-<name>`, and `app.plist` when it signs the `.app` itself (its main executable). Tauri then notarizes and staples the `.app`, signs the DMG, and signs the updater archive (`Church Hub.app.tar.gz` + `.sig`) with the updater key;
4. notarizes and staples the DMG, which Tauri only signs;
5. checks the result before keeping it: `codesign --verify --deep --strict`, `spctl` must say `accepted, source=Notarized Developer ID` for the `.app` and the DMG, `stapler validate` passes for both, the app, the sidecar and FFmpeg each carry exactly their own entitlements, all native code in the `.app` is built for that Mac's CPU (`apps/server/scripts/check-bundle-archs.ts`, which CI also runs on every build), the `.sig` verifies against `plugins.updater.pubkey`, and `bun run smoke:sidecar --app <the .app>` passes on the signed bundle of this Mac's own CPU (the other one is [CI's to start](#the-intel-build-is-never-started-on-an-apple-silicon-mac)). Besides the API, workers, MIDI and FFmpeg, that run checks with the sidecar acting as Bun (`BUN_BE_BUN=1`, `apps/server/scripts/jitProbe.ts`) that its signature lets JavaScriptCore JIT JavaScript and WebAssembly and start a Worker;
6. copies the DMG, the updater archive and its signature to `~/Library/Caches/church-hub-dev/macos-release/v<version>/`, under CI's names: `church-hub-macos-<arm64|x64>-v-<version>.dmg`, `Church.Hub_<version>_<aarch64|x64>.dmg`, `Church.Hub_<version>_<aarch64|x64>.app.tar.gz[.sig]` (Tauri names its files after the product name, Church Hub, and GitHub turns the space into a dot). `build-info.json` there records the commit it was built from.

`--arch arm64` or `--arch x64` builds one Mac only (the publish step wants both). `SMOKE_PORT` moves the smoke run off port 3098.

`--no-notarize` signs without notarizing, for a Mac of our own (the team's laptop): it needs no App Store Connect key, skips steps 4 and the `spctl`/`stapler` checks of step 5, and leaves its files in `v<version>-unnotarized/`, with no `build-info.json`, so the publish step can never pick it up. `spctl` calls it `Unnotarized Developer ID`: it opens as installed from its own DMG, but not from one downloaded through a browser.

### The Intel build is never started on an Apple Silicon Mac

It would run through Rosetta. macOS 27 is the last to have Rosetta for ordinary apps ([Apple, 1 September 2026](https://developer.apple.com/news/?id=w5ngl9k2)), and since macOS 26.4 it warns the person at the Mac that "Church Hub" will stop opening, although the Church Hub they use is the arm64 one. So the build checks the Intel bundle without starting it (CPU of every file, entitlements, signatures, notarization), and the compiled Intel sidecar is started by CI's smoke job in `test.yml`, on GitHub's Intel Mac (`macos-15-intel`, which GitHub keeps [until fall 2027](https://github.blog/changelog/2025-09-19-github-actions-macos-13-runner-image-is-closing-down/); from then on it takes an Intel Mac of our own).

Intel Macs run the x64 app natively and keep getting updates; Rosetta's end changes nothing for them. The arm64 app holds no Intel code, and what an Intel copy had downloaded (Python, Rust) is installed again for the Mac's own CPU. An Apple Silicon Mac that installed the Intel DMG is moved to the arm64 build: [auto-update.md](auto-update.md#an-intel-build-on-an-apple-silicon-mac).

## What the publish step does

`app/scripts/release/publishMacosAssets.ts v<version>` refuses to run when:
- the build is not of the tag's commit, or had uncommitted changes;
- one of the two Macs is missing;
- the release is Latest;
- the release has no `latest.json` yet (CI has not finished, and would overwrite the files).

Otherwise it uploads the eight macOS files with `--clobber`, so the download links stay the same. It also uploads CI's `latest.json` with only the `darwin-aarch64` and `darwin-x86_64` signatures changed; CI's original is kept in `ci/` next to the build. Then it checks that GitHub serves the new `latest.json`. With `--dry-run` it prints the file list and the new `latest.json`, and changes nothing on GitHub.

## Homebrew

Macs can also install the app with `brew install --cask radio-crestin/tap/church-hub`. The cask lives in the tap [radio-crestin/homebrew-tap](https://github.com/radio-crestin/homebrew-tap) as `Casks/church-hub.rb`; its source is `app/scripts/release/homebrew/church-hub.rb` here, so a change to it (a new data folder for `zap`, a new minimum macOS) goes through a PR like any other and reaches the tap with the next release. It installs the versioned DMG for the Mac's CPU, says `auto_updates true` (the app updates itself through `latest.json`, so `brew upgrade` leaves it alone), and `brew uninstall --zap` also removes the app's data, caches, preferences and its LaunchAgent.

`scripts/release.sh promote` keeps it current, in two steps of `app/scripts/release/updateHomebrewCask.ts` (`bun run release:homebrew -- v<version>` from `app/`, to run it by hand):
- before making the release Latest, with `--check`: both versioned DMGs on the release must have been uploaded by a person (the publish step above), not by CI's bot, whose DMGs are unsigned. Otherwise it stops, and nothing is promoted;
- once it is Latest: it writes the version and both DMGs' sha256 into the cask, as GitHub computed them on upload, and commits it to the tap with your `gh` login, which needs push access to `radio-crestin/homebrew-tap`. The cask never points at a pre-release, so brew and the in-app updater offer the same version. If this step fails, run `scripts/release.sh promote` again: it only updates the cask then.

To check the cask on a Mac: `brew style --cask radio-crestin/tap/church-hub` and `brew audit --cask --strict --online radio-crestin/tap/church-hub`.

## Entitlements

Each of the app's own executables gets its own (`app/tauri/entitlements/`):

| Executable | Entitlements | Why |
| --- | --- | --- |
| The app (`church-hub`) | `device.camera`, `device.audio-input` | macOS attributes FFmpeg's capture to the app, which asks for both (`Info.plist`'s usage descriptions). Only in the Developer ID build, through the shim. |
| FFmpeg | `device.camera`, `device.audio-input` | The Camera stream source. No JIT, no foreign dylibs. |
| Sidecar | `cs.allow-jit`, `cs.allow-unsigned-executable-memory`, `cs.disable-executable-page-protection`, `cs.disable-library-validation` | Bun's recommended set without `allow-dyld-environment-variables`: JavaScriptCore's JIT, bun:ffi's stubs compiled at run time (the CoreMIDI client), and the MIDI prebuild `midi.node`. No camera or microphone: those stay with FFmpeg. |
| Audio process (`church-hub-audio`) | `device.audio-input`, `cs.disable-library-validation` | It records the console's USB interface. Its voice isolator loads ONNX Runtime (`libonnxruntime.dylib`), which the server downloads on demand (`voiceIsolatorPackages.ts`, each archive pinned by its SHA-256): Microsoft's build, not signed with our Team ID, so the hardened runtime refuses it without this. Signing it ourselves isn't possible: it arrives after the build, on the church's Mac, where our signing identity never is. Scoped to this process: the app and the sidecar don't get it for that. |
| Plug-in host (`church-hub-plugin-host`) | `cs.disable-library-validation` | It loads one of the user's VST3 or CLAP plug-ins per process for Host FX, signed by their vendors' teams or not at all. The app and the sidecar never load plug-ins, so they don't need it for that. |

Every build signs the sidecar and FFmpeg ad hoc: `app/apps/server/scripts/signMacBinary.ts`, from `compile.ts` (the sidecar) and `fetch-ffmpeg.ts` (FFmpeg), without the hardened runtime, so in an ad hoc build **none is enforced**; it needs no identity, so CI cannot fail for want of one. They are enforced in the Developer ID build, which signs with `--options runtime` (step 3 above).

What was measured under the hardened runtime (2026-12-13):
- Ad hoc, with `cs.allow-jit` alone: `midi.node` is refused ("mapping process and mapped file (non-platform) have different Team IDs") and MIDI is off; with the set above it loads.
- With the Developer ID, `midi.node` is signed by the same team (step 2), and `cs.allow-jit` alone was enough on arm64 and on x64 through Rosetta: MIDI loads, `bun:ffi` opens CoreMIDI (without the JIT it fails with "bun:ffi requires the JIT"), workers and FFmpeg run, hot JavaScript is DFG-compiled and a WebAssembly loop runs about 18 times faster than without it. The set above passes the same checks, `jitProbe.ts` included. Narrowing the sidecar to `cs.allow-jit` for Developer ID builds is possible but not done.

A new native module must be signed like `midi.node`: put it among the bundle's resources and step 2 signs it. One embedded in the sidecar and extracted at run time would carry no Team ID. A new executable of the app's own gets its file in `app/tauri/entitlements/` (named like its `church-hub-<name>`), which the shim and the entitlement check pick up.

## The keys on the release Mac

| What | Where |
|---|---|
| Developer ID Application certificate and private key | login Keychain. The build finds it by `appleTeamId` |
| App Store Connect API key, for notarization | `~/.appstoreconnect/private_keys/AuthKey_<ascKeyId>.p8` |
| Team ID, API key ID, issuer ID | `~/.church-hub-signing/config.json` (`appleTeamId`, `ascKeyId`, `ascIssuerId`; set with `bun run mobile:set`) |
| Updater minisign key and its password | `~/.tauri/church-hub-updater.key`, `~/.tauri/church-hub-updater.key.password` |

They reach only `tauri build` and `notarytool`, through the environment and their own arguments; `bun install` and the other build steps never see them. The updater key is the one in the `release` environment's secrets ([auto-update.md](auto-update.md#the-signing-key)): an archive signed with any other key would leave every Mac unable to update, which is why the build checks each `.sig` against the app's public key.
