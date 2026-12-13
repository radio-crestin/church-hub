# The phone apps (Android, iOS)

The phone app is the Church Hub client in Tauri's mobile shell. It has no server of its own: it connects to the Church Hub computer, on the church Wi-Fi or, with remote access on, from anywhere over WebRTC.

## Connecting a phone

1. On the computer, open **Settings > Telefoane** (Phones) and pick the account the phone signs in with.
2. Scan the QR code:
   - with the phone's camera: the browser opens Church Hub, signed in to that account (same Wi-Fi only);
   - with **Scanează codul QR** in the app: the app connects at once.

The QR code holds the account's sign-in link, `http://<computer>:<port>/api/auth/user/<token>`. With **Acces de oriunde** (remote access) on, the link also ends in `#remote=<room>&relay=<relay>`. The browser never sends that part to the server; only the app reads it.

## Without a church computer

With no computer paired, the app opens on a first screen (`app/apps/client/src/features/phone-start/`) with two choices:
- **Use without an account** runs the web app's guest server inside the app (`startGuest`, features/public-app) on sqlite-wasm in the webview, kept on the phone between launches. It starts in the first screen's language and theme, with the sample songs (below) and no Bible. When they can't come (offline, or none uploaded yet), it opens without them, and its empty songs list says so with **Add sample songs** to try again; they come once. **Download songs** isn't there: its sources are the church computer's.
- **Connect to a church computer** is the pairing screen above. It also offers **Try the demo**, the landing page's demo church (features/demo) on `/demo`: storage in memory, nothing kept, a fresh start each time, the sample songs bookmarked and the first one live. It needs the internet: offline, the pairing screen and its loading page say so; while no sample songs are uploaded, its loading page says it isn't available yet.

The phone app ships no song lyrics and no Bible text (`build:phone` leaves the library's seed fixtures out: `shipLibrary` in `browserServerBuild.ts`; the Bible topics stay, references only). Churches add their own songs; default song lists are for later. The demo's Bible, in its language, is read when it starts from Radio Crestin's Holy-Bible-XML-Format repository on GitHub, the one the church computer downloads Bibles from: Cornilescu 1928 or the KJV, from `raw.githubusercontent.com` (which a webview may read; `github.com`'s redirect to it may not be).

### Sample songs

The guest and the demo read a small library of sample songs from the hub's public bucket, under `/cdn` (`readSampleSongs` in features/phone-start): `https://hub.radiocrestin.ro/cdn/libraries/church-hub-samples/manifest.json` and its shards, in the shared library format (`@church-hub/song-formats`). `/cdn` answers `Access-Control-Allow-Origin: *` and sets each file's Cache-Control itself (manifests a minute, shards for good).

An admin picks the songs (their rights must allow it), and uploads them by hand; nothing publishes them automatically and no token is needed:

1. Put the songs' OpenSong files in a ZIP (or export them from Church Hub as a `.chsongs` bundle).
2. In `app/apps/server`, write the library's files without sending anything:

   ```bash
   bun scripts/publish-library.ts --out <dir> <songs.zip> church-hub-samples "Sample songs"
   ```

   It prints every file it wrote:
   - `<dir>/libraries/church-hub-samples/manifest.json`
   - `<dir>/libraries/church-hub-samples/shards/<sha256>.json.gz` (one or a few)
3. Upload them to the public bucket at the same keys, `libraries/church-hub-samples/manifest.json` and `libraries/church-hub-samples/shards/<sha256>.json.gz`: the folder `<dir>/libraries/` goes to the bucket's root as it is. Set Content-Type `application/json` on the manifest and `application/gzip` on the shards, and no `Content-Encoding` (the app unzips the shards itself). Upload the shards before the manifest, so the manifest never names a shard that isn't there yet.
4. To change the songs, run it again and upload the new files; old shards may stay.

Until the files are there, the demo says it isn't available yet and a guest starts without songs.

Both modes lead back to the first screen: the sidebar's last row, Settings > Server connection and, in the demo, the bar above every page. A guest's data stays for the next time. Pairing a computer always takes precedence over the guest mode (`phoneServerMode` in `config.ts`).

### Built-in backgrounds from the hub

The phone app doesn't bundle the themes' photos and videos or the built-in gallery files. Its guest and demo servers read the public web app's copies on the hub: `https://hub.radiocrestin.ro/assets/theme-backgrounds/<name>-<hash>.<ext>` and `…/assets/default-backgrounds/…`, named by their content's hash, exactly as `build:public` publishes them (`themeBackgroundsBuild.ts`, mode `link`). When a file can't be fetched (offline, or gone from the hub), the slide shows its plain background colour and the "unavailable" mark; nothing retries in a loop.

What the hub must guarantee for this, since an installed phone app is usually older than the hub:
- **Old files stay.** A hashed file under `/assets/theme-backgrounds/` and `/assets/default-backgrounds/` keeps answering after later deploys, even when a newer build no longer has it. The name changes only when the file's content does, so an unchanged file keeps its URL from release to release.
- **CORS.** The server in the phone's webview fetches them from `tauri://localhost` (iOS) and `http://tauri.localhost` (Android). The hub answers with `Access-Control-Allow-Origin: *` (or those two origins), `Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges`, and a preflight (`OPTIONS`) that allows the `Range` header, which videos are read with (`Access-Control-Allow-Headers: Range`, methods `GET, HEAD`).
- **Byte ranges.** `206 Partial Content` answers to `Range`, as nginx gives them now: WebKit plays a video only from them.

## Remote access (away from the church Wi-Fi)

When **Acces de oriunde** is on, the computer keeps a room open on the church's signaling relay. The relay is the `/signal` routes of `churchhub-backend`, the Cloudflare Worker that live translation also uses.

At start-up, the app first tries the computer's address. When that doesn't answer and the phone was paired with remote access on, the app does this instead:

1. It leaves a WebRTC offer in the computer's room. The computer polls every 2 s and answers with `werift` (`app/apps/server/src/service/remote-access/`).
2. One data channel then carries all of the app's traffic:
   - every request (`fetch`) and WebSocket to the computer's address;
   - media loaded by URL, which arrives as blob URLs (`useMediaUrl`).
3. On the computer, the tunnel replays that traffic on a loopback listener of its own. The server counts those requests as coming from a device elsewhere, never from the computer itself. The phone signs in with its own account, like any LAN device. It gets no passwordless login, no pairing codes and no localhost-only routes.

Only STUN is used for now (Google's public servers). Two networks that both block direct connections, such as some strict corporate Wi-Fi, would need a TURN server, which isn't set up.

Turning remote access off closes the room and disconnects the phones.

## Building

The phone builds compile the client only (`tauri.android.conf.json`, `tauri.ios.conf.json`), with `bun run build:phone`: the desktop app's client, its built-in backgrounds linked on the hub (above). The sidecar, projector windows, screen sharing and audio player are desktop-only (`[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]` in `app/tauri/Cargo.toml`). `app/tauri/gen/` is generated and not committed: run `init` first in a fresh checkout, and again (after deleting `gen/android` or `gen/apple`) whenever `@tauri-apps/cli` is upgraded, since its project templates change with it. Both phone configs set the desktop `bundle.resources` to `null`, so the client dist, MIDI, sample music and backgrounds stay out of the phone bundles. `tauri-plugin-keep-screen-on` is vendored in `app/tauri-plugins/` because the published 0.1.4 sets `targetSdk` in its Android library, which the Android Gradle Plugin 9 template rejects.

### Android (Windows, Linux or macOS)

Tibi PC already has these. Elsewhere, install:
- JDK 17;
- the Android SDK command-line tools, then `sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;27.2.12479018"`;
- `rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`.

Set the environment, then build from `app/`:

```sh
export ANDROID_HOME=<sdk> NDK_HOME=<sdk>/ndk/27.2.12479018 JAVA_HOME=<jdk-17>
bun run android:init                                  # once: generates tauri/gen/android
bunx tauri android build --apk --target aarch64 --ci  # release, unsigned
bunx tauri android build --apk --debug --target aarch64 --ci  # debug, installable as is
```

The release APK is signed with the church's key:
```sh
zipalign -f -p 4 app-universal-release-unsigned.apk aligned.apk
apksigner sign --ks church-hub-release.jks --ks-key-alias church-hub --out church-hub-android.apk aligned.apk
```

Every update must be signed with the **same key**, or Android refuses to install it over the old app. Where the key is:
- Tibi PC: `%LOCALAPPDATA%\church-hub-signing\` (`church-hub-release.jks` and its password).
- Superfactory secrets: `ANDROID_KEYSTORE_FILE_SECRET` (the keystore, base64) and `ANDROID_KEYSTORE_PASSWORD`.
- For CI: the same two as GitHub repository secrets.

To install on a phone: open the APK on the phone and allow installing from that source, or run `adb install church-hub-android.apk`.

### iOS (macOS with Xcode)

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
bun run ios:init                                         # once: generates tauri/gen/apple
bunx tauri ios build --debug --target aarch64-sim --ci   # simulator, no signing (Xcode 27 needs CLI ≥ 2.12.6)
```

Installing on an iPhone needs an Apple Developer account (TestFlight or the App Store). Publishing to the stores comes later.
