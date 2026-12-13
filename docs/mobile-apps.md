# The phone apps (Android, iOS)

The phone app is the Church Hub client in Tauri's mobile shell. It has no server of its own: it connects to the Church Hub computer, on the church Wi-Fi or, with remote access on, from anywhere over WebRTC.

## Connecting a phone

1. On the computer, open **Settings > Telefoane** (Phones) and pick the account the phone signs in with.
2. Scan the QR code:
   - with the phone's camera: the browser opens Church Hub, signed in to that account (same Wi-Fi only);
   - with **Scanează codul QR** in the app: the app connects at once.

The QR code holds the account's sign-in link, `http://<computer>:<port>/api/auth/user/<token>`. With **Acces de oriunde** (remote access) on, the link also ends in `#remote=<room>&relay=<relay>`. The browser never sends that part to the server; only the app reads it.

## Without a church computer

Paired with a church computer, the phone is the usual app. With no computer paired, it opens on a first screen (`app/apps/client/src/features/phone-start/`):
- **Connect to your church computer** (first): the pairing screen above. "Sign in" (Google, Apple), opening the user's churches as the web app does, will join it there.
- **Browse songs and the Bible**: Church Hub's public library and a Bible, read only (`app/apps/client/src/features/phone-browse/`). Its songs are listed, searched and opened with the web app's church-page views (`ChurchSongs`, `ChurchSongView`); the Bible is read a chapter at a time, in the app's language. Nothing is editable and nothing is kept on the phone: no server runs, no library is stored. Offline, it says it needs the internet; while the public library is empty, that its songs aren't available.
- **Try the demo**: the landing page's demo church (features/demo) on `/demo`, to try the app. Storage in memory, nothing kept, a fresh start each time, the public library's songs bookmarked and the first one live. Offline, the first screen and its loading page say it needs the internet; while the public library is empty, its loading page says it isn't available yet. The sidebar's last row, Settings > Server connection and the bar above every page lead back to the first screen.

Each view is a step in the page's history, so the phone's Back returns to the first screen. Pairing a computer always takes precedence (`needsApiUrlConfiguration` and `isPhoneDemo` in `config.ts`).

The app ships no song lyrics and no Bible text: the desktop and phone builds leave the library's seed fixtures out (`shipLibrary` in `browserServerBuild.ts`; only the public web build ships them, for its guest and demo). The Bible topics stay (references only). Churches add their own songs; default song lists are for later. The Bible (browse and demo) comes from Radio Crestin's Holy-Bible-XML-Format repository on GitHub, the one the church computer downloads Bibles from, release `v1.0.1`, read from `raw.githubusercontent.com` (which a webview may read; `github.com`'s redirect to it may not be). One public-domain version per app language, nothing else (`RADIO_CRESTIN_BIBLES` in features/phone-browse):
- Romanian: **Cornilescu 1928** (`data/Romanian1928Bible.xml`, "Romanian Cornilescu 1928", public domain), not the revised Cornilescu (RCCV), which is copyrighted.
- English: **King James Version** (`data/EnglishKJBible.xml`, "English KJV", public domain). The repository has no World English Bible; in the UK the KJV stays under Crown letters patent.

### The public library

Browsing and the demo read Church Hub's public library from the hub's public bucket, under `/cdn` (`PUBLIC_LIBRARY` in features/phone-browse): `https://hub.radiocrestin.ro/cdn/libraries/church-hub-public/manifest.json` and its shards, in the shared library format (`@church-hub/song-formats`). `/cdn` answers `Access-Control-Allow-Origin: *` and sets each file's Cache-Control itself (manifests a minute, shards for good), so the app's origins need no other setting.

An admin picks the songs (their rights must allow it), whitelists them and uploads them by hand; nothing publishes them automatically and no token is needed:

1. Put the songs' OpenSong files in a ZIP (or export them from Church Hub as a `.chsongs` bundle).
2. In `app/apps/server`, write the library's files without sending anything:

   ```bash
   bun scripts/publish-library.ts --out <dir> <songs.zip> church-hub-public "Church Hub"
   ```

   It prints every file it wrote:
   - `<dir>/libraries/church-hub-public/manifest.json`
   - `<dir>/libraries/church-hub-public/shards/<sha256>.json.gz` (one or a few)
3. Upload them to the public bucket at the same keys, `libraries/church-hub-public/manifest.json` and `libraries/church-hub-public/shards/<sha256>.json.gz`: the folder `<dir>/libraries/` goes to the bucket's root as it is. Set Content-Type `application/json` on the manifest and `application/gzip` on the shards, and no `Content-Encoding` (the app unzips the shards itself). Upload the shards before the manifest, so the manifest never names a shard that isn't there yet.
4. To change the songs, run it again and upload the new files; old shards may stay.

### Built-in backgrounds from the hub

The phone app doesn't bundle the themes' photos and videos or the built-in gallery files. Its demo server reads the public web app's copies on the hub: `https://hub.radiocrestin.ro/assets/theme-backgrounds/<name>-<hash>.<ext>` and `…/assets/default-backgrounds/…`, named by their content's hash, exactly as `build:public` publishes them (`themeBackgroundsBuild.ts`, mode `link`). When a file can't be fetched (offline, or gone from the hub), the slide shows its plain background colour and the "unavailable" mark; nothing retries in a loop.

What the hub must guarantee for this, since an installed phone app is usually older than the hub:
- **CORS and byte ranges** (in this repo: `app/apps/client/deploy/nginx.conf`, location `/assets/`). The server in the phone's webview fetches the files from `tauri://localhost` (iOS) and `http://tauri.localhost` (Android); nginx answers with `Access-Control-Allow-Origin: *` and `Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges` (on a 404 too, so it reads as one), answers the preflight (`OPTIONS`: methods `GET, HEAD`, header `Range`) with 204, and serves `Range` as `206 Partial Content`: WebKit plays a video only from them. A 404 is never cached.
- **Old files stay** (infra, outside this repo). Each release's image holds only its own build, so the hashed files under `/assets/theme-backgrounds/` and `/assets/default-backgrounds/` must be kept in the S3 storage the hub serves `/assets/` from, release after release, and keep answering after a newer build stops shipping them; the infrastructure repository sets that up. A name changes only when the file's content does, so an unchanged file keeps its URL from release to release.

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
