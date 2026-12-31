# Auto-update

Church Hub updates itself through the Tauri updater plugin. The operator
sees "Version X is available", presses Download, then Install and restart.
Everything after that is automatic: the app closes, the new version is
installed, the app opens again. Songs, schedules, settings and logs live in
the per-user data directory (`%APPDATA%\church-hub` on Windows,
`~/Library/Application Support/church-hub` on macOS, `~/.config/church-hub`
on Linux) and are never touched.

## What happens, step by step

1. **Check** — every hour, and on "Check now", the webview calls the plugin's
   `check()`. The plugin fetches
   `https://hub.radiocrestin.ro/cdn/releases/latest.json`, the hub's own copy
   of GitHub's Latest release ([release-downloads.md](release-downloads.md)),
   and compares the manifest's version with the running one as semver, in
   Rust. When the hub can't be reached it fetches
   `https://github.com/radio-crestin/church-hub/releases/latest/download/latest.json`
   instead, as v0.1.118 and older always do. Neither ever answers a draft or
   a pre-release.
2. **Download** — the plugin streams the platform artifact into memory and
   verifies its minisign signature against the public key compiled into the
   app (`plugins.updater.pubkey` in `app/tauri/tauri.conf.json`). A file that
   does not verify is never installed. The client retries network failures
   three times.
3. **Prepare** — the client invokes `prepare_update_install` (Rust,
   `app/tauri/src/updater.rs`). It writes `app-update-pending.json` to the data
   directory, stops the sidecar and waits for port 3000 to be released. On
   Windows this matters: the plugin exits through `std::process::exit`, which
   skips the normal exit handling, and a sidecar still running would keep
   `church-hub-sidecar.exe` locked while the installer replaces it.
4. **Install**
   - *Windows*: the plugin runs the NSIS installer with `/P /R /UPDATE` and
     exits. `/P` skips every wizard page and leaves only the progress bar,
     which closes itself. `/UPDATE` is Tauri's in-place upgrade mode: no
     uninstall of the previous version, shortcuts and autostart kept, WebView2
     not reinstalled. `/R` relaunches the app when the install succeeds. The
     installer is built per-user (`%LOCALAPPDATA%\Church Hub`, or the
     `church-hub` folder of an install from before the rename), so no UAC
     prompt appears. `app/tauri/windows/hooks.nsh` adds a pre-install step
     that stops a lingering `church-hub-sidecar.exe`, as a second line of
     defence.
   - *macOS*: the plugin extracts the `.app.tar.gz` into a temporary
     directory, moves the current bundle aside and the new one into place
     (two renames on the same volume), then the client calls `relaunch()`.
   - *Linux*: the plugin writes the new AppImage over the old file's name, then
     the client calls `relaunch()` ([Linux](#linux)).
5. **Verify** — on the next launch the Rust side reads the marker. If the
   running version is the one that was installed, a toast says "Updated to
   vX". If it is not, the update did not land and the operator is told so,
   with a pointer to the logs. Either way the marker is removed.
6. **What's new** — the first start of a new version opens a window with what
   changed: a short list, a video and a link to the full notes. It opens only
   on a start with nothing on air (no presentation, live stream or
   recording), and again from Settings > About. The list is bundled with the
   app, so it shows without internet too; the words and the videos also come
   from the hub's copy of the version's release: `church-hub-notes` in its
   body, and `whats-new-{en,ro}.mp4` with their `.jpg` pictures in its files,
   which the server passes on (`GET /api/whats-new/<version>/<file>`) and which load
   only when someone plays them. When the video can't be had the window says
   why: not on the hub yet (404), no internet (504), or an error. An administrator whose church has
   no cloud backups is first asked to sign in to them, in a window of its
   own; "What's new" opens once that is answered.

## An Intel build on an Apple Silicon Mac

A Mac with Apple Silicon can run the Intel (x64) DMG through Rosetta, but
Apple's support article 102527 says macOS 28 keeps Rosetta only for certain
older games: Intel apps stop opening there. The plugin picks its manifest
entry from the architecture the app was compiled for, so on its own such a
Mac would ask for `darwin-x86_64` forever.

`app/tauri/src/updater_plugin.rs` sets the plugin up instead. When the Intel
build runs translated (`sysctlbyname("sysctl.proc_translated")` is 1; it is
0 natively, and missing on Macs without Rosetta), it:

- looks first at the `latest.json` on its own version's release, then at the
  usual endpoints. The latest release is older than a pre-release, so an
  Intel pre-release would otherwise never find an update to move to;
- asks `latest.json` for `darwin-aarch64` (the plugin's `target`), so the
  Apple Silicon `.app.tar.gz` is downloaded, verified and unpacked over the
  running bundle like any other update;
- takes the same version as an update too, not only a newer one: the move
  must not wait for a release to come out before macOS 28 does. Once the
  Apple Silicon build runs, it is native and only newer versions count
  again, so nothing repeats;
- logs `[updater] Intel build running under Rosetta: updates come from
  darwin-aarch64` in the Tauri log at startup.

The app knows the move by its version, the one already running
(`isMoveToAppleSilicon.ts`), and says so in the notification, in Settings ›
Updates and in About: this copy is for Intel Macs, macOS 28 won't open it
here, and the one for the Mac's own chip installs the same way as an update.
It has a notification of its own, since the same version may already be in
the history as an update.

What the Intel build had downloaded into the data folder is Intel code too,
and would keep Rosetta in use after the move. The agents' Python and Rust
for another CPU therefore count as not ready (`builtForOtherCpu.ts`):
Python installs again at the next start, with the libraries agents had
added, where a person had allowed installs; Rust when it is next asked for.
Intel Macs and the Apple Silicon build are unchanged.

## The rename to Church Hub

Up to v0.1.109 the desktop app's `productName` was `church-hub`; it is
`Church Hub` since. What stays `church-hub`, so installed copies update in
place:

- the identifier `com.church-hub` and the data folders (`paths.ts` and
  `logging.rs` name them `church-hub` themselves, not after the product);
- the executable, `mainBinaryName`: `Contents/MacOS/church-hub`,
  `church-hub.exe`, `/usr/bin/church-hub`, next to `church-hub-sidecar` and
  `church-hub-ffmpeg`;
- the autostart entry (`autostart_plugin` in `app/tauri/src/lib.rs`);
- the iOS product name (`tauri.ios.conf.json`), and the versioned release
  assets the website links (`church-hub-<os>-<arch>-v-<version>.<ext>`).

How an install from before the rename takes the first Church Hub update:

- **macOS**: the updater unpacks the archive's `Church Hub.app` *into the
  path of the running app* (`tauri-plugin-updater`, macOS `install_inner`:
  the archive's top folder is skipped and the contents replace the bundle
  the executable runs from). So `/Applications/church-hub.app` stays where
  it is, with the new contents: one copy, same Dock icon. The menu bar says
  Church Hub (`CFBundleName`); Finder and the Dock may keep showing the
  file name, church-hub. Installing from a new DMG puts `Church Hub.app`
  beside it: then drag church-hub to the Trash (the data stays, and the
  autostart entry follows the copy that runs: `refresh_autostart_path`).
- **Windows**: Tauri's installer finds a previous install by the product
  name only (`HKCU\Software\church-hub\<productName>`), so on its own it
  would install a second copy in `%LOCALAPPDATA%\Church Hub`.
  `app/tauri/windows/hooks.nsh` prevents that: before copying files it
  switches to the folder of a `church-hub` install, if one is there, and
  afterwards removes its Add/Remove Programs entry and remembered folder
  and renames its Start menu and desktop shortcuts to Church Hub. The
  executable's path does not change, so taskbar pins and the autostart
  entry keep working.
- **Linux**: the first in-app update came with v0.1.120, long after the rename.

## Linux

Church Hub ships as an AppImage, one file the user keeps where they like. The
updater downloads the new AppImage, checks its signature like on the other
systems, and puts it in the old file's place (`tauri-plugin-updater`,
`install_appimage`), under the old file's name.

- Its entry in `latest.json` is `linux-x86_64-appimage`. CI doesn't write it:
  `scripts/release.sh promote` adds it (`app/scripts/release/publishLinuxUpdater.ts`),
  after checking the AppImage's signature against the app's own key. A release
  without a Linux build gets no entry: the app then says a newer version exists
  and links to the download page.
- The file must be in a folder the user may write to. `prepare_update_install`
  asks before it stops anything, and the update page says to move the file.
- To try an update without a release: `app/scripts/linux/update-trial.ts`
  (`docs/linux-desk.md`).

## Release workflow

`.github/workflows/build-release.yml`:

- `bundle.createUpdaterArtifacts: true` makes the bundler produce the
  updater artifacts and sign them: `Church Hub.app.tar.gz` + `.sig` on macOS,
  `Church Hub_<version>_x64-setup.exe` + `.sig` on Windows. `tauri-action`
  uploads them to the draft release along with the DMG and the setup exe
  (GitHub turns the space into a dot: `Church.Hub_…`).
- The `create-release` job refuses to run when `TAURI_SIGNING_PRIVATE_KEY`
  is not set, and each build job fails if no `.sig` was produced. An unsigned
  release would be one no installed copy could update to.
- The `updater-manifest` job runs once all three builds are up. It finds
  the `.sig` files on the release by their tails (`_aarch64.app.tar.gz.sig`,
  `_x64.app.tar.gz.sig`, `_x64-setup.exe.sig`), so a change in how
  `tauri-action` names the archives does not break it, and writes
  `latest.json` with the download URLs and signatures for `darwin-aarch64`,
  `darwin-x86_64` and `windows-x86_64`, plus the release body as `notes`.
- The same job then publishes the release, after checking that both DMGs,
  the setup exe and `latest.json` are on it. Nothing publishes earlier: the
  artifact upload step keeps the draft (`draft: true`), so `latest` never
  points at a release whose manifest is still missing. A build that fails
  leaves a draft behind, which can be deleted or re-run.

## Pre-release first, then Latest

The hub offers what GitHub marks **Latest** and nothing else, so that is when
a release reaches churches. Every release goes out
as a **pre-release** first, so its installers can be tried by hand; churches
get it only once GitHub's full tests passed on exactly its files and it is
promoted.

1. `scripts/release.sh <version>` on a branch: the version bump, merged as a PR.
   It needs the version's notes and "What's new" videos in English and Romanian
   first; the `release-notes` skill (`.claude/skills/release-notes/SKILL.md`)
   says how they are written, translated by Codex, and filmed.
2. `scripts/release.sh tag`, on the computer that made the videos: makes the
   v<version> release as a pre-release draft with the videos in it, then tags
   the merge commit on main. CI builds the installers for every platform
   (macOS Apple Silicon and Intel, Windows, Linux), writes `latest.json` and,
   with CodeQL green, publishes the release as a pre-release. It doesn't wait
   for the full tests: once the release is out it starts them on the tag
   (`test.yml`, a run of its own, about an hour), unless they passed already
   on exactly these files, on the release branch. A part no Mac took starts
   again by itself (`test-rerun.yml`).
3. On the release Mac, replace CI's unsigned macOS files with signed and
   notarized ones: `bun run release:macos:build`, then
   `bun run release:macos:publish -- v<version>`
   ([macos-signing.md](macos-signing.md)).
4. Download the installers from the release page and try them.
5. `scripts/release.sh promote`: refuses while the full tests have not passed
   on exactly the tag's files, and says how to run them
   (`app/scripts/release/requireTested.ts`). Then it marks the release Latest
   and waits until GitHub's `latest.json` and the hub's both report its
   version: a few minutes, since the hub looks every 5 and copies the files
   signed since. Installed apps offer the update from then on. It then points
   the Homebrew cask at it ([macos-signing.md](macos-signing.md#homebrew)). It
   also refuses while the macOS DMGs are still CI's unsigned ones or the
   videos are missing.

A release never promoted stays a pre-release, and churches keep the previous
Latest: that is what happened to v0.1.103 (CH-078). A tag pushed without
`release.sh tag` (from the GitHub UI) is published as a pre-release too.

To check what churches get: `gh release list -L 3` shows which release is
Latest, and
`curl -s https://hub.radiocrestin.ro/cdn/releases/latest.json | jq .version`
reports the version the hub offers.

### Who can meet a version before its tests passed

- Whoever opens its page on GitHub, where it says "Pre-release".
- **Linux visitors of the website**, while no stable version the hub keeps
  whole has a Linux file: the page then links the newest pre-release's
  (`app/apps/landing/src/release/pickDownloads.ts`), marked as a test version.
  That ends with the first promoted version that has one. Macs and Windows
  get Latest's.

### Marked Latest on GitHub's page

A version can also be marked Latest by hand, on its GitHub page. Then
`guard-latest.yml` makes the same check as `promote`, and puts a version whose
full tests did not pass, or that GitHub can't answer for, back to pre-release;
it says so in the "CI is failing" issue. What it can't do:

- **It acts after the change**: the version is Latest for about a minute,
  longer while all of GitHub's machines are busy. If the hub looks in that
  time (it does every 5 minutes), it offers the version until its next look.
  `promote` checks first and has no such gap: use it.
- **It runs the tag's own copy**, so it isn't there for the versions up to
  v0.1.129. Those were published only after their tests passed.
- **It acts when a version becomes a release**, not when an older release is
  marked Latest again: going back to one always works.

## The signing key

The updater trusts exactly one minisign key pair. The public half is in
`tauri.conf.json`; the private half must be in the secrets of the `release`
environment (Settings → Environments → release), which only `v*` tags may
use. PR and main builds don't get it: they skip the updater files and ship
only the installers.

| Secret | Content |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | the private key file, as text |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | its password |

Losing the private key means no installed copy can ever accept another
update, because the public key is compiled into every build. Keep it backed
up outside the repository. Rotating it requires shipping one release signed
with the old key whose `tauri.conf.json` carries the new public key.

To generate a new pair:

```bash
cd app
bunx tauri signer generate -w ~/.tauri/church-hub-updater.key
```

## Trying it locally

The plugin can only replace a packaged app, so the flow is exercised on a
release build, never with `tauri dev`. Point a development build at a test
manifest by editing `plugins.updater.endpoints` in `app/tauri/tauri.conf.json`
for that build only (`TAURI_CONFIG` set around `release:macos:build` does
not reach the bundle). A plain-http test server also needs
`"dangerousInsecureTransportProtocol": true` there. With `{{target}}` in
the URL, e.g.
`http://127.0.0.1:20020/{{target}}/{{arch}}/{{current_version}}/latest.json`,
the local server's log shows which entry the app asks for: an Intel build
run through Rosetta asks for `/darwin-aarch64/x86_64/<version>/latest.json`.
