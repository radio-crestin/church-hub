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
- a song's link (`/<slug>/song/<id>`) or a shared screen's (`/<slug>/watch#c=…`): the web app's page of it, read from Church Hub's backend. It needs no computer, opens on a phone not paired yet, and leads back to the app.

A phone not paired yet asks to connect first, then opens the page. Invite links (`/<slug>/join#t=…`) stay in the browser, since the app pairs with the computer's QR code. So do a church's own address and its public pages: Android can't tell `/<slug>` from the backend's `/api/…` paths.

The app reads the backend through Tauri's HTTP client (`relayFetch`): the backend's CORS list doesn't know the app's origin.

The app reads a shared screen's relay and a song's sync service only on Church Hub's own backends (`trustedBackendUrl`): a link naming any other host gets the hub's instead, so a crafted link can't send the phone's HTTP client to its own network.

Which links the phone hands to the app:
- Android: `plugins.deep-link.mobile` in `app/tauri/tauri.conf.json`, the app's intent filter. It lists paths rather than taking every path: Android can't leave out `/login` (Google's sign-in return) or the backend's `/api/…` pages, which a verified catch-all would take from the browser.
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

A sideloaded release APK is signed with the church's key, `church-hub-release.jks` on Tibi PC (`%LOCALAPPDATA%\church-hub-signing\`):
```sh
zipalign -f -p 4 app-universal-release-unsigned.apk aligned.apk
apksigner sign --ks church-hub-release.jks --ks-key-alias church-hub --out church-hub-android.apk aligned.apk
```

Every update must be signed with the **same key**, or Android refuses to install it over the old app. Store builds use their own key: see [Releasing to the stores](#releasing-to-the-stores).

To install on a phone: open the APK on the phone and allow installing from that source, or run `adb install church-hub-android.apk`.

### iOS (macOS with Xcode)

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
bun run ios:init                                         # once: generates tauri/gen/apple
bunx tauri ios build --debug --target aarch64-sim --ci   # simulator, no signing (Xcode 27 needs CLI ≥ 2.12.6)
```

Installing on an iPhone needs an Apple Developer account (TestFlight or the App Store): see [Releasing to the stores](#releasing-to-the-stores).

## Releasing to the stores

The store apps are `ro.radiocrestin.churchhub` on both stores, published by Bringes Technology SRL (Apple team `CKFK7S3569`). The ID is permanent once published. The desktop app keeps `com.church-hub`, so its data folder never moves. The phone configs set both (`tauri.ios.conf.json`, `tauri.android.conf.json`).

**Keys stay on the release Mac, never in a checkout or on CI.** The repo is public:
- `~/.church-hub-signing/` (0700) holds the Android upload key `android-upload.jks` and `config.json`. That file holds identifiers only: the Apple team, the App Store Connect key ID and the issuer ID. `bun run mobile:set <name> <value>` sets one of them.
- Passwords are in the macOS Keychain, service `church-hub-signing`. The scripts pass them to the signing tools through the environment and never write them to a file.
- The App Store Connect API key stays in `~/.appstoreconnect/private_keys/AuthKey_<id>.p8`, where `altool` looks for it.
- `.gitignore` refuses key files (`*.jks`, `*.p8`, `*.p12`, `*.mobileprovision`, `keystore.properties`), and the gitleaks hook checks every commit.
- Back up the folder and the Keychain entry to a password manager. Google can replace a lost upload key, but that takes days. A lost Apple key is revoked and made again in App Store Connect.

From `app/`, on the release Mac:

| Step | Command | Result |
|---|---|---|
| Android upload key, once | `bun run mobile:android:key` | `~/.church-hub-signing/android-upload.jks`, password in the Keychain; prints the SHA-256 fingerprint |
| Android release | `bun run mobile:android:release` | `tauri/gen/android/church-hub-<version>.aab`, signed with the upload key, for the Play Console |
| iOS issuer ID, once | `bun run mobile:set ascIssuerId <id>` | It is shown in App Store Connect › Users and Access › Integrations › App Store Connect API |
| iOS release | `bun run mobile:ios:upload` | Signs the app (Xcode's automatic signing with the API key), builds `church-hub.ipa` and sends it to TestFlight |

Each upload needs a new version: the stores take the version from `tauri.conf.json`. Android's version code is `major×1000000 + minor×1000 + patch`.

Google Play: the account is personal, so before the first public release the app needs a closed test with at least 12 testers, opted in for 14 days in a row. Then apply for production access in the Play Console. Play App Signing keeps the app's signing key; our key only uploads.
