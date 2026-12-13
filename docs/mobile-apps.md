# The phone apps (Android, iOS)

The phone app is the Church Hub client in Tauri's mobile shell. It has no server of its own: it connects to the Church Hub computer, on the church Wi-Fi or, with remote access on, from anywhere over WebRTC.

## Connecting a phone

1. On the computer, open **Settings > Telefoane** (Phones) and pick the account the phone signs in with.
2. Scan the QR code:
   - with the phone's camera: the browser opens Church Hub, signed in to that account (same Wi-Fi only);
   - with **Scanează codul QR** in the app: the app connects at once.

The QR code holds the account's sign-in link, `http://<computer>:<port>/api/auth/user/<token>`. With **Acces de oriunde** (remote access) on, the link also ends in `#remote=<room>&relay=<relay>`. The browser never sends that part to the server; only the app reads it.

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

## Links that open the app

With the app installed, the phone opens the hub's links (`https://hub.radiocrestin.ro/…`) in it, on the page the web app shows for them (`app/apps/client/src/features/app-links/`):
- a church's app page (`/<slug>/songs/12`): the same page (`/songs/12`) on the computer the phone is paired with;
- a screen link (`/<slug>/screen/<n>#g=…`): that screen, shown with the phone's own account;
- a song's link (`/<slug>/song/<id>`) or a shared screen's (`/<slug>/watch#c=…`): the web app's page of it, read from Church Hub's backend. It needs no computer, opens on a phone not paired yet, and leads back to the app;
- an invite (`/<slug>/join#t=…`, or an older `/join#c=…`): the phone connects to that church's computer (below);
- a church's own address (`/<slug>`): the app's home.

A phone not paired yet asks to connect first, then opens the page.

The app reads the backend through Tauri's HTTP client (`relayFetch`): the backend's CORS list doesn't know the app's origin. It reads a shared screen's relay, a song's sync service and an invite's service and relay only on Church Hub's own backends (`trustedBackendUrl`): a link naming any other host gets the hub's instead, so a crafted link can't send the phone's HTTP client to its own network.

### Joining by an invite
An invite ("Invită în aplicație") connects the phone the way the web app joins (`app/apps/client/src/features/phone-join/`):
1. The sync service says, for the invite's device token, whose device it is and where the church computer answers (its remote access room and relay).
2. The phone connects to the computer over WebRTC through that room, and signs in there with the device token as the invite's user (`POST /api/auth/device-login`).
3. It keeps the room and relay as its pairing, with the tunnel's own address (`http://church-pc.invalid`) as the computer's, and the device token. At every start it reaches the computer through the room and signs in with the token again; a closed tunnel starts the app over. The computer keeps the session in memory and checks with the service that the device still stands, so removing the device on the computer signs the phone out.

The computer needs **Acces de oriunde** on: an invite names no address on the church Wi-Fi. A phone already connected to a church computer asks before it switches, unless the invite is for the same computer's room. Pairing by the computer's QR code later replaces the invite's pairing.

Which links the phone hands to the app:
- Android: `plugins.deep-link.mobile` in `app/tauri/tauri.conf.json`, the app's intent filter. It lists paths rather than taking every path: Android can't leave out `/login` (Google's sign-in return) or the backend's `/api/…` pages, which a verified catch-all would take from the browser. A church's own address and its public pages stay in the browser there.
- iOS: the hub's `apple-app-site-association`, which the web app's build writes next to `assetlinks.json`. How the hub serves both: `docs/app-links.md`.
- The web app's Android banner: `churchhub://hub.radiocrestin.ro/<path>`, any path, read as the same https link. Only its intent (which names the app's package) uses this scheme, so it takes no link from the browser.

The iOS App ID `ro.radiocrestin.churchhub` (team `CKFK7S3569`) needs the Associated Domains capability. The build adds `applinks:hub.radiocrestin.ro` to the app's entitlements.

## Building

The phone builds compile the client only (`tauri.android.conf.json`, `tauri.ios.conf.json`). The sidecar, projector windows, screen sharing and audio player are desktop-only (`[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]` in `app/tauri/Cargo.toml`). `app/tauri/gen/` is generated and not committed: run `init` first in a fresh checkout, and again (after deleting `gen/android` or `gen/apple`) whenever `@tauri-apps/cli` is upgraded, since its project templates change with it. Both phone configs set the desktop `bundle.resources` to `null`, so the client dist, MIDI, sample music and backgrounds stay out of the phone bundles. `tauri-plugin-keep-screen-on` is vendored in `app/tauri-plugins/` because the published 0.1.4 sets `targetSdk` in its Android library, which the Android Gradle Plugin 9 template rejects.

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
