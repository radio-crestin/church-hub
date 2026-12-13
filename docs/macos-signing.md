# Signed macOS builds

The macOS app churches download (the DMGs and the updater archives on a GitHub release) is signed with Bringes' Developer ID and notarized by Apple, so it opens without the "damaged" warning or `xattr -c`. The signing happens on the release Mac only: its keys never go into the repository or CI. CI still builds every platform for each tag. Its macOS build stays unsigned, and the release Mac then replaces CI's macOS files on the release with the signed ones. Windows is not signed yet (no certificate).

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
4. Try the installers from the release page, then `scripts/release.sh promote`.

If CI's macOS jobs are re-run after step 3, they upload unsigned files again: run step 3 again.

## What the build does

`app/scripts/release/buildMacosSigned.ts` builds the Intel Mac, then Apple Silicon, the same way CI does (`build-desktop.yml`). It runs in CI's environment: `CI=true`, and the backend from the `BACKEND_PUBLIC_URL` repo variable, read with `gh` at build time. For each Mac it:

1. compiles the sidecar for that target (`apps/server/scripts/compile.ts <triple>`), with that target's MIDI module and FFmpeg;
2. signs every Mach-O file among the bundle's resources (today `midi-native/midi.node`) with the Developer ID. Tauri signs the app and its `externalBin` (sidecar, FFmpeg) but not resources, and Apple refuses unsigned code anywhere in the bundle;
3. runs `tauri build --target <triple> --bundles app,dmg`. Tauri signs with the hardened runtime and `app/tauri/Entitlements.plist`, notarizes and staples the `.app`, signs the DMG, and signs the updater archive (`church-hub.app.tar.gz` + `.sig`) with the updater key;
4. notarizes and staples the DMG, which Tauri only signs;
5. checks the result before keeping it: `codesign --verify --deep --strict`, `spctl` must say `accepted, source=Notarized Developer ID` for the `.app` and the DMG, `stapler validate` passes for both, all native code in the `.app` is built for that Mac's CPU (`apps/server/scripts/check-bundle-archs.ts`, which CI also runs on every build), the `.sig` verifies against `plugins.updater.pubkey`, and `bun run smoke:sidecar --app <the .app>` passes on the signed bundle (the Intel one through Rosetta, when this Mac has it). Besides the API, workers, MIDI and FFmpeg, that run checks with the sidecar acting as Bun (`BUN_BE_BUN=1`, `apps/server/scripts/jitProbe.ts`) that its signature lets JavaScriptCore JIT JavaScript and WebAssembly and start a Worker;
6. copies the DMG, the updater archive and its signature to `~/Library/Caches/church-hub/macos-release/v<version>/`, under CI's names: `church-hub-macos-<arm64|x64>-v-<version>.dmg`, `church-hub_<version>_<aarch64|x64>.dmg`, `church-hub_<version>_<aarch64|x64>.app.tar.gz[.sig]`. `build-info.json` there records the commit it was built from.

`--arch arm64` or `--arch x64` builds one Mac only (the publish step wants both). On an Apple Silicon Mac the Intel build's smoke run needs Rosetta, which macOS 28 limits to old games (Apple's support article 102527). Where `arch -x86_64 /usr/bin/true` fails, the build skips only that smoke run, with a warning: the Intel bundle is then checked by `check-bundle-archs` and the signature and notarization checks alone, which stay required. Intel Macs run the x64 app natively, and the arm64 app holds no Intel code. `SMOKE_PORT` moves the smoke run off port 3098.

## What the publish step does

`app/scripts/release/publishMacosAssets.ts v<version>` refuses to run when:
- the build is not of the tag's commit, or had uncommitted changes;
- one of the two Macs is missing;
- the release is Latest;
- the release has no `latest.json` yet (CI has not finished, and would overwrite the files).

Otherwise it uploads the eight macOS files with `--clobber`, so the download links stay the same. It also uploads CI's `latest.json` with only the `darwin-aarch64` and `darwin-x86_64` signatures changed; CI's original is kept in `ci/` next to the build. Then it checks that GitHub serves the new `latest.json`. With `--dry-run` it prints the file list and the new `latest.json`, and changes nothing on GitHub.

## Entitlements

`app/tauri/Entitlements.plist` applies to every executable Tauri signs (the app, the Bun sidecar, FFmpeg):

| Entitlement | Why |
|---|---|
| `device.camera`, `device.audio-input` | FFmpeg captures the camera and microphone for the "Camera" stream source |
| `cs.allow-jit` | Bun's JavaScriptCore JIT; without it `bun:ffi`, which opens CoreMIDI, fails with "bun:ffi requires the JIT" |

Nothing else is needed, as tested under the hardened runtime on arm64, and on x64 through Rosetta. With `allow-jit` alone the JIT is on: hot JavaScript gets DFG-compiled and a WebAssembly loop runs about 18 times faster than without it. Workers, FFmpeg and MIDI work, so these are not needed:
- not `disable-library-validation`: the one native module loaded from disk (`midi.node`) carries the same Team ID;
- not `allow-unsigned-executable-memory`, `disable-executable-page-protection` or `allow-dyld-environment-variables`, which Bun's documentation lists. Leaving out the DYLD one keeps other processes from injecting libraries into the app.

A new native module must be signed like `midi.node`: put it among the bundle's resources and step 2 signs it. One embedded in the sidecar and extracted at run time would be refused by library validation.

## The keys on the release Mac

| What | Where |
|---|---|
| Developer ID Application certificate and private key | login Keychain. The build finds it by `appleTeamId` |
| App Store Connect API key, for notarization | `~/.appstoreconnect/private_keys/AuthKey_<ascKeyId>.p8` |
| Team ID, API key ID, issuer ID | `~/.church-hub-signing/config.json` (`appleTeamId`, `ascKeyId`, `ascIssuerId`; set with `bun run mobile:set`) |
| Updater minisign key and its password | `~/.tauri/church-hub-updater.key`, `~/.tauri/church-hub-updater.key.password` |

They reach only `tauri build` and `notarytool`, through the environment and their own arguments; `bun install` and the other build steps never see them. The updater key is the one in the `release` environment's secrets ([auto-update.md](auto-update.md#the-signing-key)): an archive signed with any other key would leave every Mac unable to update, which is why the build checks each `.sig` against the app's public key.
